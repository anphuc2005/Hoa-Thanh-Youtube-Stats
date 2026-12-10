import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { appSettings, exchangeRates } from "@/db/schema";
import { DEFAULT_USD_TO_VND } from "@/lib/constants";

type RateResult = {
  rate: number;
  source: "override" | "auto" | "fallback";
  rateDate: string;
};

// Per-instance memory cache: the rate only changes once a day, so avoid
// hitting the database (and the external FX API) on every analytics request.
const CACHE_TTL_MS = 10 * 60 * 1000;
let cached: { value: RateResult; expiresAt: number } | null = null;

export function invalidateUsdToVndCache() {
  cached = null;
}

export async function getUsdToVndRate(): Promise<RateResult> {
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const value = await resolveUsdToVndRate();
  cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

async function resolveUsdToVndRate(): Promise<RateResult> {
  const today = new Date().toISOString().slice(0, 10);
  if (!isDatabaseConfigured()) {
    return { rate: DEFAULT_USD_TO_VND, source: "fallback", rateDate: today };
  }

  const db = getDb();

  // Admin override and today's cached rate are independent -> query in parallel
  const [[overrideSetting], [cachedToday]] = await Promise.all([
    db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, "usd_to_vnd_override"))
      .limit(1),
    db
      .select()
      .from(exchangeRates)
      .where(eq(exchangeRates.rateDate, today))
      .limit(1),
  ]);

  if (
    overrideSetting?.value?.enabled === true &&
    typeof overrideSetting.value?.rate === "number" &&
    overrideSetting.value.rate > 0
  ) {
    return {
      rate: overrideSetting.value.rate,
      source: "override",
      rateDate: today,
    };
  }

  if (cachedToday) {
    return {
      rate: Number(cachedToday.usdToVnd),
      source: "auto",
      rateDate: cachedToday.rateDate,
    };
  }

  // Fetch live daily rate from free Open Exchange Rate API (with a short timeout)
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = (await res.json()) as { rates?: { VND?: number } };
      const vnd = json.rates?.VND;
      if (vnd && vnd > 10000) {
        await db
          .insert(exchangeRates)
          .values({
            rateDate: today,
            usdToVnd: vnd.toFixed(2),
            source: "open.er-api.com",
          })
          .onConflictDoNothing();

        return { rate: vnd, source: "auto", rateDate: today };
      }
    }
  } catch {
    // Fallback to latest saved rate in DB
  }

  const [latest] = await db
    .select()
    .from(exchangeRates)
    .orderBy(desc(exchangeRates.rateDate))
    .limit(1);

  if (latest) {
    return {
      rate: Number(latest.usdToVnd),
      source: "fallback",
      rateDate: latest.rateDate,
    };
  }

  return { rate: DEFAULT_USD_TO_VND, source: "fallback", rateDate: today };
}
