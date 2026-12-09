import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { appSettings, exchangeRates } from "@/db/schema";
import { DEFAULT_USD_TO_VND } from "@/lib/constants";

export async function getUsdToVndRate(): Promise<{
  rate: number;
  source: "override" | "auto" | "fallback";
  rateDate: string;
}> {
  const today = new Date().toISOString().slice(0, 10);
  if (!isDatabaseConfigured()) {
    return { rate: DEFAULT_USD_TO_VND, source: "fallback", rateDate: today };
  }

  const db = getDb();

  // 1. Check Admin manual override first
  const [overrideSetting] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, "usd_to_vnd_override"))
    .limit(1);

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

  // 2. Check cached daily rate
  const [cachedToday] = await db
    .select()
    .from(exchangeRates)
    .where(eq(exchangeRates.rateDate, today))
    .limit(1);

  if (cachedToday) {
    return {
      rate: Number(cachedToday.usdToVnd),
      source: "auto",
      rateDate: cachedToday.rateDate,
    };
  }

  // 3. Fetch live daily rate from free Open Exchange Rate API
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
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
