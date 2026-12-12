const GOOGLE_OAUTH_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_OAUTH_TOKEN = "https://oauth2.googleapis.com/token";
const YT_ANALYTICS_BASE = "https://youtubeanalytics.googleapis.com/v2/reports";

export const GOOGLE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
];

function getOAuthCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
  if (!clientId || !clientSecret) {
    throw new Error("GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET chưa được cấu hình");
  }
  return {
    clientId,
    clientSecret,
    redirectUri: `${appUrl}/api/oauth/google/callback`,
  };
}

export function buildGoogleAuthUrl(state: string): string {
  const { clientId, redirectUri } = getOAuthCredentials();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_OAUTH_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${GOOGLE_OAUTH_AUTH}?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
}> {
  const { clientId, clientSecret, redirectUri } = getOAuthCredentials();
  const res = await fetch(GOOGLE_OAUTH_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google token exchange failed: ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };
  if (!data.refresh_token) {
    throw new Error(
      "Google không trả về refresh_token. Hãy thu hồi quyền ứng dụng trong Tài khoản Google và kết nối lại."
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope ?? GOOGLE_OAUTH_SCOPES.join(" "),
  };
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  const { clientId, clientSecret } = getOAuthCredentials();
  const res = await fetch(GOOGLE_OAUTH_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Refresh token failed: ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in,
  };
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<{
  email: string;
  sub: string;
}> {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error("Không lấy được thông tin email Google");
  }
  const data = (await res.json()) as { email: string; sub: string };
  return { email: data.email, sub: data.sub };
}

export async function fetchAuthorizedChannelIds(
  accessToken: string
): Promise<string[]> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) throw new Error("Không xác minh được kênh thuộc tài khoản Google.");
  const data = (await res.json()) as { items?: { id: string }[] };
  return (data.items ?? []).map((item) => item.id);
}

export interface DailyAnalyticsRow {
  metricDate: string;
  views: number;
  watchTimeMinutes: number;
  avgViewDurationSec: number;
  subscribersGained: number;
  subscribersLost: number;
  revenueUsd: number | null;
}

/**
 * Fetch daily analytics from YouTube Analytics API.
 * Falls back gracefully to non-monetary metrics if channel is not monetized.
 */
export async function fetchChannelDailyAnalytics(
  accessToken: string,
  youtubeChannelId: string,
  startDate: string,
  endDate: string
): Promise<DailyAnalyticsRow[]> {
  const runQuery = async (metrics: string) => {
    const params = new URLSearchParams({
      ids: `channel==${youtubeChannelId}`,
      startDate,
      endDate,
      dimensions: "day",
      metrics,
      sort: "day",
    });
    return fetch(`${YT_ANALYTICS_BASE}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
  };

  const fullMetrics =
    "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,estimatedRevenue";
  const basicMetrics =
    "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost";

  // Revenue may lag behind views. Keep the basic report's full date coverage.
  const basicRes = await runQuery(basicMetrics);
  if (!basicRes.ok) {
    throw new Error(`YouTube Analytics API error (${basicRes.status})`);
  }
  const basic = (await basicRes.json()) as { rows?: (string | number)[][] };
  const revenueByDay = new Map<string, number>();
  const monetaryRes = await runQuery(fullMetrics).catch(() => null);
  if (monetaryRes?.ok) {
    const monetary = (await monetaryRes.json()) as { rows?: (string | number)[][] };
    for (const row of monetary.rows ?? []) {
      if (row[6] != null && Number.isFinite(Number(row[6]))) revenueByDay.set(String(row[0]), Number(row[6]));
    }
  }
  // Missing scope, non-monetized channel or unavailable money report is unknown, never zero.
  return (basic.rows ?? []).map((row) => ({
    metricDate: String(row[0]),
    views: Number(row[1] ?? 0),
    watchTimeMinutes: Number(row[2] ?? 0),
    avgViewDurationSec: Number(row[3] ?? 0),
    subscribersGained: Number(row[4] ?? 0),
    subscribersLost: Number(row[5] ?? 0),
    revenueUsd: revenueByDay.get(String(row[0])) ?? null,
  }));
}
