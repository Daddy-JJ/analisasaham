import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLotFromShares,
  getWibDateString,
  checkMarketDataStaleness,
  parseCacheBypassQuery,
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

test('Market Freshness: getWibDateString formats Asia/Jakarta calendar dates across UTC midnight and invalid Date', () => {
  // 2026-12-01T18:00:00Z is 2026-12-02 01:00:00 WIB
  const wibNextDay = new Date('2026-12-01T18:00:00Z');
  assert.strictEqual(getWibDateString(wibNextDay), '2026-12-02');

  // 2026-12-02T10:30:00Z is 2026-12-02 17:30:00 WIB
  const wibSameDay = new Date('2026-12-02T10:30:00Z');
  assert.strictEqual(getWibDateString(wibSameDay), '2026-12-02');

  // Invalid Date falls back cleanly without throwing RangeError
  assert.match(getWibDateString(new Date(Number.NaN)), /^\d{4}-\d{2}-\d{2}$/);
});

test('Market Freshness: checkMarketDataStaleness flags multi-weekday lag without false-flagging weekends, H-1 EOD, or invalid calendar dates', () => {
  // Friday Nov 27 viewed on Sunday Nov 29 (0 weekday sessions elapsed -> not stale)
  const sundayNow = new Date('2026-11-29T05:00:00Z');
  assert.deepStrictEqual(checkMarketDataStaleness('2026-11-27', sundayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });

  // Friday Nov 27 viewed on Monday Nov 30 (1 weekday behind -> normal H-1 EOD)
  const mondayNow = new Date('2026-11-30T03:00:00Z');
  assert.deepStrictEqual(checkMarketDataStaleness('2026-11-27', mondayNow), {
    isStale: false,
    tradingDaysBehind: 1,
  });

  // Tuesday Dec 1 EOD viewed on Wednesday Dec 2 (1 weekday behind -> within default maxAllowedLagDays=1)
  const wednesdayNow = new Date('2026-12-02T10:41:00Z');
  assert.deepStrictEqual(checkMarketDataStaleness('2026-12-01', wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 1,
  });

  // Monday Nov 30 viewed on Wednesday Dec 2 (2 weekdays -> stale under default 1, allowed under custom 2)
  assert.deepStrictEqual(checkMarketDataStaleness('2026-11-30', wednesdayNow), {
    isStale: true,
    tradingDaysBehind: 2,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('2026-11-30', wednesdayNow, 2), {
    isStale: false,
    tradingDaysBehind: 2,
  });

  // Friday Nov 27 viewed on Wednesday Dec 2 (Mon Nov 30, Tue Dec 1, Wed Dec 2 = 3 weekdays -> stale!)
  assert.deepStrictEqual(checkMarketDataStaleness('2026-11-27', wednesdayNow), {
    isStale: true,
    tradingDaysBehind: 3,
  });

  // Same day, future date, rollover date, null/undefined, or invalid string never throws or false-flags
  assert.deepStrictEqual(checkMarketDataStaleness('2026-12-02', wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('2026-12-03', wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('2026-02-31', wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness(null, wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness(undefined, wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
  assert.deepStrictEqual(checkMarketDataStaleness('', wednesdayNow), {
    isStale: false,
    tradingDaysBehind: 0,
  });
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
