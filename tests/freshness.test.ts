import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLotFromShares,
  getWibDateString,
  getWibClockParts,
  isIdxTradingDay,
  getExpectedLatestEodDateWib,
  checkMarketDataStaleness,
  parseCacheBypassQuery,
  computeVolumeStatsFromBars,
} from '../lib/market-freshness';
import { formatDotNumber } from '../lib/broksum-parser';

test('Market Freshness: formatLotFromShares and formatDotNumber handle edge numbers safely', () => {
  assert.strictEqual(formatLotFromShares(9_792_100), 97_921);
  assert.strictEqual(formatLotFromShares(23_941_900), 239_419);
  assert.strictEqual(formatLotFromShares(150), 2);
  assert.strictEqual(formatLotFromShares(0), 0);
  assert.strictEqual(formatLotFromShares(-500), 0);
  assert.strictEqual(formatLotFromShares(Number.NaN), 0);
  assert.strictEqual(formatLotFromShares(Number.POSITIVE_INFINITY), 0);
  assert.strictEqual(formatLotFromShares(Number.NEGATIVE_INFINITY), 0);
  assert.strictEqual(formatDotNumber(Number.POSITIVE_INFINITY), '0');
  assert.strictEqual(formatDotNumber(Number.NEGATIVE_INFINITY), '0');
});

test('Market Freshness: getWibDateString & getWibClockParts format Asia/Jakarta across UTC midnight and invalid Date', () => {
  // 2026-12-01T18:00:00Z is 2026-12-02 01:00:00 WIB
  const wibNextDay = new Date('2026-12-01T18:00:00Z');
  assert.strictEqual(getWibDateString(wibNextDay), '2026-12-02');
  assert.deepStrictEqual(getWibClockParts(wibNextDay), {
    dateStr: '2026-12-02',
    hour: 1,
    minute: 0,
    weekday: 3,
  });

  // 2026-12-02T15:05:00Z is 2026-12-02 22:05:00 WIB (past 22:00 deadline)
  const wibPastCutoff = new Date('2026-12-02T15:05:00Z');
  assert.deepStrictEqual(getWibClockParts(wibPastCutoff), {
    dateStr: '2026-12-02',
    hour: 22,
    minute: 5,
    weekday: 3,
  });

  // Invalid Date falls back cleanly without throwing RangeError
  assert.match(getWibDateString(new Date(Number.NaN)), /^\d{4}-\d{2}-\d{2}$/);
});

test('Market Freshness: 22:00 WIB cutoff and BEI holiday calendar determine expected EOD date cleanly', () => {
  // BEI holidays & weekends
  assert.strictEqual(isIdxTradingDay('2026-12-02'), true); // Wed normal trading day
  assert.strictEqual(isIdxTradingDay('2026-12-05'), false); // Sat
  assert.strictEqual(isIdxTradingDay('2026-12-25'), false); // Christmas holiday BEI
  assert.strictEqual(isIdxTradingDay('2026-12-24'), false); // Christmas collective leave BEI

  // Wed Dec 2 18:26 WIB (before 22:00 WIB): Maxlong expected latest EOD is Tue Dec 1
  const wedBeforeCutoff = new Date('2026-12-02T11:26:00Z');
  assert.strictEqual(getExpectedLatestEodDateWib(wedBeforeCutoff, 22), '2026-12-01');

  // Wed Dec 2 22:05 WIB (past 22:00 WIB): Maxlong expected latest EOD is Wed Dec 2
  const wedAfterCutoff = new Date('2026-12-02T15:05:00Z');
  assert.strictEqual(getExpectedLatestEodDateWib(wedAfterCutoff, 22), '2026-12-02');

  // Mon Nov 30 10:00 WIB (before 22:00 WIB): skips Sun/Sat -> expects Fri Nov 27
  const monMorning = new Date('2026-11-30T03:00:00Z');
  assert.strictEqual(getExpectedLatestEodDateWib(monMorning, 22), '2026-11-27');

  // Mon Dec 28 10:00 WIB (after Thu 24 + Fri 25 holidays + Sat 26 + Sun 27): expects Wed Dec 23
  const afterChristmas = new Date('2026-12-28T03:00:00Z');
  assert.strictEqual(getExpectedLatestEodDateWib(afterChristmas, 22), '2026-12-23');
});

test('Market Freshness: checkMarketDataStaleness enforces 22:00 WIB Mon-Fri trading-day cutoff without flagging holidays or pre-cutoff H-1', () => {
  const wedBefore22 = new Date('2026-12-02T11:26:00Z'); // 18:26 WIB
  const wedAfter22 = new Date('2026-12-02T15:05:00Z'); // 22:05 WIB

  // 2026-12-01 EOD viewed at 18:26 WIB on Dec 2 -> still within Maxlong 22:00 window (0 days late)
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-12-01', wedBefore22, { cutoffHourWib: 22, maxAllowedLagDays: 0 }),
    { isStale: false, tradingDaysBehind: 0 }
  );

  // 2026-12-01 EOD viewed at 22:05 WIB on Dec 2 -> past 22:00 WIB cutoff (1 trading day behind -> stale)
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-12-01', wedAfter22, { cutoffHourWib: 22, maxAllowedLagDays: 0 }),
    { isStale: true, tradingDaysBehind: 1 }
  );

  // Yahoo close expectation (18:00 WIB) at 18:26 WIB expects 2026-12-02 -> 2026-12-01 is 1 day behind
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-12-01', wedBefore22, { cutoffHourWib: 18, maxAllowedLagDays: 0 }),
    { isStale: true, tradingDaysBehind: 1 }
  );

  // Friday Nov 27 viewed at 18:26 WIB on Dec 2 under 22:00 WIB cutoff: behind Mon 11-30 and Tue 12-01 = 2 trading days
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-11-27', wedBefore22, { cutoffHourWib: 22, maxAllowedLagDays: 0 }),
    { isStale: true, tradingDaysBehind: 2 }
  );

  // Dec 23 viewed on Dec 28 morning (skipping Dec 24-27 holidays/weekend) -> fresh!
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-12-23', new Date('2026-12-28T03:00:00Z'), { cutoffHourWib: 22, maxAllowedLagDays: 0 }),
    { isStale: false, tradingDaysBehind: 0 }
  );

  // Sunday Nov 29 viewing Friday Nov 27 -> 0 trading days behind
  assert.deepStrictEqual(
    checkMarketDataStaleness('2026-11-27', new Date('2026-11-29T05:00:00Z')),
    { isStale: false, tradingDaysBehind: 0 }
  );

  // Invalid, future, rollover, and null/undefined dates never throw or false-flag
  assert.deepStrictEqual(checkMarketDataStaleness('2026-12-02', wedAfter22), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('2026-12-03', wedAfter22), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('2026-02-31', wedAfter22), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness(null, wedAfter22), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness(undefined, wedAfter22), {
    isStale: false,
    tradingDaysBehind: 0,
  });
});

test('Market Freshness: computeVolumeStatsFromBars calculates EOD share volume, SMA20, ratio, and signal cleanly', () => {
  const prev19 = Array.from({ length: 19 }, (_, i) => ({
    date: `2026-11-${String(i + 3).padStart(2, '0')}`,
    volume: 15_000_000,
  }));
  const bars = [
    ...prev19,
    { date: '2026-12-01', volume: 10_966_600 },
  ];
  const stats = computeVolumeStatsFromBars(bars, '2026-12-01');
  assert.ok(stats);
  assert.strictEqual(stats.latest, 10_966_600);
  assert.strictEqual(stats.ratio, 0.74);
  assert.strictEqual(stats.signal, 'DRY');
});

test('Market Freshness: parseCacheBypassQuery blocks unknown params and non-boolean refresh values', () => {
  assert.deepStrictEqual(
    parseCacheBypassQuery(new URLSearchParams('ticker=SIDO&refresh=true'), ['ticker', 'refresh'], ['refresh']),
    { ok: true, bypass: true }
  );
  assert.deepStrictEqual(
    parseCacheBypassQuery(new URLSearchParams('ticker=SIDO'), ['ticker', 'refresh'], ['refresh']),
    { ok: true, bypass: false }
  );
  const unknown = parseCacheBypassQuery(
    new URLSearchParams('ticker=SIDO&cb=123'),
    ['ticker', 'refresh'],
    ['refresh']
  );
  assert.strictEqual(unknown.ok, false);

  const nonBool = parseCacheBypassQuery(
    new URLSearchParams('ticker=SIDO&refresh=1'),
    ['ticker', 'refresh'],
    ['refresh']
  );
  assert.strictEqual(nonBool.ok, false);
});
