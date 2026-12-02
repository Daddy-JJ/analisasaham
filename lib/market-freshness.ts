/**
 * Pure market-data freshness and unit conversion helpers.
 * Kept dependency-free with relative imports so Node test runner loads it directly.
 */

/**
 * Converts IDX share volume to standard 100-share lots.
 */
export function formatLotFromShares(shares: number): number {
  if (!Number.isFinite(shares) || shares <= 0) {
    return 0;
  }
  return Math.round(shares / 100);
}

/**
 * Computes current YYYY-MM-DD calendar date in Asia/Jakarta (WIB).
 * Falls back to current clock if given an invalid Date to prevent RangeError.
 */
export function getWibDateString(now: Date = new Date()): string {
  const validDate = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(validDate);
}

/**
 * Counts weekday trading sessions elapsed between dataDate (YYYY-MM-DD) and current WIB date.
 * Returns { isStale, tradingDaysBehind } so UI can warn when EOD/chart lags behind (>1 weekday).
 */
export function checkMarketDataStaleness(
  dataDate: string | null | undefined,
  now: Date = new Date(),
  maxAllowedLagDays = 1
): { isStale: boolean; tradingDaysBehind: number } {
  const normalizedDate = typeof dataDate === 'string' ? dataDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const cursor = new Date(`${normalizedDate}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || cursor.toISOString().slice(0, 10) !== normalizedDate) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const todayWib = getWibDateString(now);
  if (normalizedDate >= todayWib) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const end = new Date(`${todayWib}T00:00:00Z`);
  if (Number.isNaN(end.getTime())) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const safeMaxLag =
    Number.isFinite(maxAllowedLagDays) && maxAllowedLagDays >= 0
      ? Math.floor(maxAllowedLagDays)
      : 1;

  let weekdays = 0;
  let guard = 0;
  while (cursor < end && weekdays < 30 && guard < 100) {
    guard += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      weekdays += 1;
    }
  }

  return {
    isStale: weekdays > safeMaxLag,
    tradingDaysBehind: weekdays,
  };
}

/**
 * Validates allowed query keys and boolean cache-bypass params ('true' | 'false')
 * to prevent Edge cache-key fragmentation via arbitrary query parameters.
 */
export function parseCacheBypassQuery(
  searchParams: URLSearchParams,
  allowedKeys: readonly string[],
  bypassKeys: readonly string[]
): { ok: true; bypass: boolean } | { ok: false; error: string } {
  const allowedSet = new Set(allowedKeys);
  for (const key of Array.from(searchParams.keys())) {
    if (!allowedSet.has(key)) {
      return { ok: false, error: `Parameter query '${key}' tidak didukung.` };
    }
  }

  let bypass = false;
  for (const key of bypassKeys) {
    const values = searchParams.getAll(key);
    if (values.length > 1) {
      return { ok: false, error: `Parameter '${key}' duplikat tidak diizinkan.` };
    }
    const raw = values[0];
    if (raw !== undefined) {
      if (raw !== 'true' && raw !== 'false') {
        return { ok: false, error: `Parameter '${key}' harus bernilai 'true' atau 'false'.` };
      }
      if (raw === 'true') {
        bypass = true;
      }
    }
  }

  return { ok: true, bypass };
}
