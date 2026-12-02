/**
 * Pure market-data freshness, IDX exchange calendar, EOD volume, and unit conversion helpers.
 * Kept dependency-free with relative imports so Node test runner loads it directly.
 */

export interface WibClockParts {
  dateStr: string;
  hour: number;
  minute: number;
  weekday: number;
}

export interface StalenessOptions {
  maxAllowedLagDays?: number;
  cutoffHourWib?: number;
  holidays?: ReadonlySet<string>;
}

export interface EodVolumeStats {
  latest: number;
  avg20d: number;
  ratio: number;
  signal: 'VOLUME_SURGE' | 'DRY' | 'LOW' | 'NORMAL';
}

/**
 * Official IDX (BEI) exchange holidays and collective leave dates (YYYY-MM-DD).
 * Based on BEI Peng-00171/BEI.POP/09-2025 for 2026 plus adjacent year boundaries.
 */
export const IDX_EXCHANGE_HOLIDAYS: ReadonlySet<string> = new Set([
  // Late Dec 2025 boundaries
  '2025-12-25',
  '2025-12-26',
  '2025-12-31',
  // Official BEI 2026 Holidays
  '2026-01-01',
  '2026-01-16',
  '2026-02-16',
  '2026-02-17',
  '2026-03-18',
  '2026-03-19',
  '2026-03-20',
  '2026-03-23',
  '2026-03-24',
  '2026-04-03',
  '2026-05-01',
  '2026-05-14',
  '2026-05-15',
  '2026-05-27',
  '2026-05-28',
  '2026-06-01',
  '2026-06-16',
  '2026-08-17',
  '2026-08-25',
  '2026-12-24',
  '2026-12-25',
  '2026-12-31',
  // New Year 2027
  '2027-01-01',
]);

function parseValidIsoDate(dateStr: string): Date | null {
  const normalized = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return null;
  }
  const parsed = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
    return null;
  }
  return parsed;
}

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const parsed = parseValidIsoDate(isoDate);
  if (!parsed) return isoDate;
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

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
 * Extracts WIB (Asia/Jakarta) calendar date, 24h hour/minute, and weekday (0=Sun..6=Sat).
 */
export function getWibClockParts(now: Date = new Date()): WibClockParts {
  const validDate = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(validDate);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  const dateStr = `${year}-${month}-${day}`;
  const rawHour = Number(pick('hour'));
  const rawMinute = Number(pick('minute'));
  const parsedDate = parseValidIsoDate(dateStr);

  return {
    dateStr,
    hour: Number.isFinite(rawHour) ? rawHour % 24 : 0,
    minute: Number.isFinite(rawMinute) ? rawMinute : 0,
    weekday: parsedDate ? parsedDate.getUTCDay() : 0,
  };
}

/**
 * Computes current YYYY-MM-DD calendar date in Asia/Jakarta (WIB).
 */
export function getWibDateString(now: Date = new Date()): string {
  return getWibClockParts(now).dateStr;
}

/**
 * Returns true if YYYY-MM-DD is a weekday (Mon-Fri) and not an IDX exchange holiday.
 */
export function isIdxTradingDay(
  dateStr: string,
  holidays: ReadonlySet<string> = IDX_EXCHANGE_HOLIDAYS
): boolean {
  const parsed = parseValidIsoDate(dateStr);
  if (!parsed) return false;
  const day = parsed.getUTCDay();
  if (day === 0 || day === 6) return false;
  return !holidays.has(parsed.toISOString().slice(0, 10));
}

/**
 * Computes expected latest EOD date in WIB, giving EOD/MCP ingestion until `cutoffHourWib`
 * (default 22:00 WIB) on trading days (Mon-Fri excluding IDX holidays) to publish today's close.
 */
export function getExpectedLatestEodDateWib(
  now: Date = new Date(),
  cutoffHourWib = 22,
  holidays: ReadonlySet<string> = IDX_EXCHANGE_HOLIDAYS
): string {
  const safeCutoff =
    Number.isFinite(cutoffHourWib) && cutoffHourWib >= 0 && cutoffHourWib <= 24
      ? cutoffHourWib
      : 22;
  const { dateStr, hour } = getWibClockParts(now);

  if (isIdxTradingDay(dateStr, holidays) && hour >= safeCutoff) {
    return dateStr;
  }

  let cursor = shiftIsoDateDays(dateStr, -1);
  let guard = 0;
  while (!isIdxTradingDay(cursor, holidays) && guard < 30) {
    guard += 1;
    cursor = shiftIsoDateDays(cursor, -1);
  }
  return cursor;
}

/**
 * Checks whether `dataDate` lags behind the expected latest IDX trading-day EOD cutoff.
 * Allows Maxlong EOD/MCP until 22:00 WIB on trading days and ignores weekends/BEI holidays.
 */
export function checkMarketDataStaleness(
  dataDate: string | null | undefined,
  now: Date = new Date(),
  maxAllowedLagDaysOrOptions?: number | StalenessOptions
): { isStale: boolean; tradingDaysBehind: number } {
  const normalizedDate = typeof dataDate === 'string' ? dataDate.trim() : '';
  const dataParsed = parseValidIsoDate(normalizedDate);
  if (!dataParsed) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const opts: StalenessOptions =
    typeof maxAllowedLagDaysOrOptions === 'number'
      ? { maxAllowedLagDays: maxAllowedLagDaysOrOptions }
      : maxAllowedLagDaysOrOptions || {};

  const safeMaxLag =
    Number.isFinite(opts.maxAllowedLagDays) && (opts.maxAllowedLagDays ?? 0) >= 0
      ? Math.floor(opts.maxAllowedLagDays!)
      : 0;
  const cutoffHourWib = opts.cutoffHourWib ?? 22;
  const holidays = opts.holidays ?? IDX_EXCHANGE_HOLIDAYS;

  const expectedLatestDate = getExpectedLatestEodDateWib(now, cutoffHourWib, holidays);
  if (normalizedDate >= expectedLatestDate) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  const cursor = new Date(dataParsed.getTime());
  const end = parseValidIsoDate(expectedLatestDate);
  if (!end) {
    return { isStale: false, tradingDaysBehind: 0 };
  }

  let tradingDaysBehind = 0;
  let guard = 0;
  while (cursor < end && tradingDaysBehind < 30 && guard < 100) {
    guard += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const iso = cursor.toISOString().slice(0, 10);
    if (isIdxTradingDay(iso, holidays)) {
      tradingDaysBehind += 1;
    }
  }

  return {
    isStale: tradingDaysBehind > safeMaxLag,
    tradingDaysBehind,
  };
}

/**
 * Computes share volume, 20-day SMA, ratio, and volume signal from EOD OHLCV bars.
 */
export function computeVolumeStatsFromBars(
  bars: ReadonlyArray<{ date?: string; time?: string; volume?: number }>,
  targetDate?: string
): EodVolumeStats | null {
  if (!Array.isArray(bars) || bars.length === 0) return null;

  const valid = bars
    .map((b) => ({
      date: String(b.date || b.time || '').trim(),
      volume: Number(b.volume ?? 0),
    }))
    .filter((b) => parseValidIsoDate(b.date) !== null && Number.isFinite(b.volume) && b.volume > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (valid.length === 0) return null;

  const trimmedTarget = typeof targetDate === 'string' ? targetDate.trim() : '';
  const upToTarget =
    trimmedTarget && parseValidIsoDate(trimmedTarget)
      ? valid.filter((b) => b.date <= trimmedTarget)
      : valid;
  const series = upToTarget.length > 0 ? upToTarget : valid;

  const latest = series[series.length - 1].volume;
  const window = series.slice(-20);
  const avg20d = Math.round(window.reduce((sum, item) => sum + item.volume, 0) / window.length);
  const ratio = avg20d > 0 ? Number((latest / avg20d).toFixed(2)) : 1;

  let signal: EodVolumeStats['signal'] = 'NORMAL';
  if (ratio >= 1.5) signal = 'VOLUME_SURGE';
  else if (ratio <= 0.75) signal = 'DRY';
  else if (ratio < 0.9) signal = 'LOW';

  return { latest, avg20d, ratio, signal };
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
