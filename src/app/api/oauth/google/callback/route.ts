import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  channelAuditLogs,
  channelGoogleConnections,
  channels,
} from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { syncSingleChannel } from "@/services/channel-sync";
import {
  exchangeGoogleCode,
  fetchAuthorizedChannelIds,
  fetchGoogleUserInfo,
} from "@/services/youtube-analytics";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );

  if (error) {
    return NextResponse.redirect(`${appUrl}/?oauth=error&reason=${encodeURIComponent(error)}`);
  }

  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/?oauth=error&reason=missing_params`);
  }

  try {
    const parsedState = JSON.parse(decryptSecret(state)) as {
      channelId: string;
      userId: string;
      ts: number;
    };

    if (Date.now() - parsedState.ts > 15 * 60 * 1000) {
      throw new Error("Phiên kết nối Google đã hết hạn, vui lòng thử lại.");
    }

    const db = getDb();
    const [channel] = await db
      .select()
      .from(channels)
      .where(eq(channels.id, parsedState.channelId))
      .limit(1);

    if (!channel) {
      throw new Error("Kênh không tồn tại.");
    }

    const tokens = await exchangeGoogleCode(code);
    const userInfo = await fetchGoogleUserInfo(tokens.accessToken);
    const authorizedIds = await fetchAuthorizedChannelIds(tokens.accessToken);

    if (
      authorizedIds.length > 0 &&
      !authorizedIds.includes(channel.youtubeChannelId)
    ) {
      // Soft check: warn if account might not own this channel ID, still save or warn
      console.warn(
        `OAuth email ${userInfo.email} authorized IDs [${authorizedIds.join(",")}] vs target ${channel.youtubeChannelId}`
      );
    }

    const now = new Date();
    const refreshExpires = new Date(now.getTime() + 7 * 24 * 3600 * 1000); // Testing mode: 7 days

    await db
      .insert(channelGoogleConnections)
      .values({
        channelId: channel.id,
        googleEmail: userInfo.email,
        googleSubjectId: userInfo.sub,
        encryptedAccessToken: encryptSecret(tokens.accessToken),
        encryptedRefreshToken: encryptSecret(tokens.refreshToken),
        tokenExpiresAt: new Date(now.getTime() + tokens.expiresIn * 1000),
        refreshTokenExpiresAt: refreshExpires,
        scopes: tokens.scope,
        status: "connected",
        lastError: null,
        connectedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: channelGoogleConnections.channelId,
        set: {
          googleEmail: userInfo.email,
          googleSubjectId: userInfo.sub,
          encryptedAccessToken: encryptSecret(tokens.accessToken),
          encryptedRefreshToken: encryptSecret(tokens.refreshToken),
          tokenExpiresAt: new Date(now.getTime() + tokens.expiresIn * 1000),
          refreshTokenExpiresAt: refreshExpires,
          scopes: tokens.scope,
          status: "connected",
          lastError: null,
          connectedAt: now,
          updatedAt: now,
        },
      });

    await db.insert(channelAuditLogs).values({
      channelId: channel.id,
      actorId: parsedState.userId,
      action: "Kết nối Google Analytics OAuth",
      changes: {
        googleEmail: { from: null, to: userInfo.email },
      },
    });

    // Trigger initial 365-day backfill immediately
    await syncSingleChannel(channel.id, {
      syncType: "backfill",
      backfillDays: 365,
    });

    return NextResponse.redirect(
      `${appUrl}/?channelId=${channel.id}&oauth=connected`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "OAuth error";
    return NextResponse.redirect(
      `${appUrl}/?oauth=error&reason=${encodeURIComponent(msg)}`
    );
  }
}
