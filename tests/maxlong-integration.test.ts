import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTickerForMaxlong,
  fetchPrimaryStockData,
  fetchPrimaryBroksum,
  fetchPrimaryScreener,
} from '../lib/maxlong-client';

const originalFetch = globalThis.fetch;
process.env.MAXLONG_API_KEY = 'test-maxlong-key';

function getUrlString(url: any): string {
  if (typeof url === 'string') return url;
  if (url && typeof url.url === 'string') return url.url;
  if (url && typeof url.href === 'string') return url.href;
  return String(url);
}

test('Maxlong Ticker Normalization: correctly maps indices and clean tickers', () => {
  assert.equal(normalizeTickerForMaxlong('^JKSE'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('JKSE'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('IHSG'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('COMPOSITE'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('BBCA.JK'), 'BBCA');
  assert.equal(normalizeTickerForMaxlong('bbca.jk'), 'BBCA');
  assert.equal(normalizeTickerForMaxlong('TLKM'), 'TLKM');
  assert.equal(normalizeTickerForMaxlong('^NVDA'), 'NVDA');
});

test('Maxlong Primary Market Data: parses Maxlong official records correctly', async () => {
  const mockRecords = Array.from({ length: 25 }, (_, i) => {
    const day = (i + 1).toString().padStart(2, '0');
    return {
      date: `2026-03-${day}`,
      open: 10000 + i * 10,
      high: 10100 + i * 10,
      low: 9950 + i * 10,
      close: 10050 + i * 10,
      volume: 1000000 + i * 1000,
    };
  });

  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/eod/history')) {
      return new Response(
        JSON.stringify({
          ok: true,
          records: mockRecords,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  try {
    const data = await fetchPrimaryStockData('BBCA');
    assert.ok(data);
    assert.equal(data.tickerClean, 'BBCA');
    assert.equal(data.dataSource, 'maxlong-official');
    assert.equal(data.price, 10050 + 24 * 10);
    assert.ok(Array.isArray(data.bars) && data.bars.length === 25);
    assert.ok(typeof data.ma20 === 'number');
    assert.ok(typeof data.rsi14 === 'number');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Maxlong Primary Market Data: handles IHSG composite index', async () => {
  const mockRecords = Array.from({ length: 25 }, (_, i) => {
    const day = (i + 1).toString().padStart(2, '0');
    return {
      date: `2026-03-${day}`,
      open: 7200 + i * 5,
      high: 7250 + i * 5,
      low: 7180 + i * 5,
      close: 7220 + i * 5,
      volume: 5000000,
    };
  });

  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/eod/history')) {
      return new Response(
        JSON.stringify({
          ok: true,
          records: mockRecords,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  try {
    const data = await fetchPrimaryStockData('IHSG');
    assert.ok(data);
    assert.equal(data.tickerClean, 'IHSG');
    assert.equal(data.symbol, '^JKSE');
    assert.equal(data.dataSource, 'maxlong-official');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Maxlong Primary Broksum: maps EOD share volume (not IDR totalValue) and parses bandarmology', async () => {
  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/bandarmology/ticker/factors')) {
      return new Response(
        JSON.stringify({
          latest: {
            ticker: 'BBCA',
            date: '2026-03-25',
            bandarSide: 'ACCUMULATION',
            bandarValue: 12500000000,
            brokerConcentrationPct: 65.5,
            foreignBuyValue: 30000000000,
            foreignSellValue: 10000000000,
            netForeignValue: 20000000000,
            netForeignStreakSide: 'ACCUMULATION',
            netForeignStreakLength: 5,
            totalValue: 50000000000,
            foreignFlowMa20: -25000000000,
            topNetBuyers: [
              { code: 'ZP', name: 'Maybank', buyValue: 15000000000, buyAvgPrice: 10100, investorGroups: ['FOREIGN'] },
              { code: 'CC', name: 'Mandiri', buyValue: 10000000000, buyAvgPrice: 10050, investorGroups: ['DOMESTIC'] },
            ],
            topNetSellers: [
              { code: 'YP', name: 'Mirae', sellValue: 8000000000, sellAvgPrice: 10000, investorGroups: ['RETAIL'] },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('/api/broksum/ticker/brokers')) {
      return new Response(
        JSON.stringify({
          topBuyers: [
            { brokerCode: 'ZP', buyValue: 15000000000, avgPrice: 10100, investorGroups: ['FOREIGN'] },
            { brokerCode: 'CC', buyValue: 10000000000, avgPrice: 10050, investorGroups: ['DOMESTIC'] },
          ],
          topSellers: [
            { brokerCode: 'YP', sellValue: 8000000000, avgPrice: 10000, investorGroups: ['RETAIL'] },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('/api/eod/history')) {
      const eodRecords = Array.from({ length: 20 }, (_, i) => ({
        date: `2026-03-${String(i + 6).padStart(2, '0')}`,
        open: 10000,
        high: 10100,
        low: 9900,
        close: 10050,
        volume: i === 19 ? 10_966_600 : 15_000_000,
      }));
      return new Response(
        JSON.stringify({ ok: true, records: eodRecords }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  try {
    const result = await fetchPrimaryBroksum('BBCA');
    assert.ok(result);
    assert.ok(result.data);
    assert.equal(result.data.ticker, 'BBCA');
    assert.equal(result.data.bandarSide, 'ACCUMULATION');
    assert.equal(result.data.bandarValue, 12500000000);
    assert.equal(result.data.topBuyers.length, 2);
    assert.equal(result.data.topSellers.length, 1);
    assert.equal(result.source, 'maxlong-official');
    assert.equal(result.data.volume.latest, 10_966_600);
    assert.notEqual(result.data.volume.latest, 50_000_000_000);
    assert.equal(result.data.volume.signal, 'DRY');
    assert.ok(result.broksumText.includes('ACCUMULATION'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Maxlong Primary Screener: parses screener universe and maps buy grid & confluence', async () => {
  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/screener/max')) {
      return new Response(
        JSON.stringify({
          records: [
            {
              ticker: 'BBCA',
              name: 'Bank Central Asia Tbk',
              price: 10200,
              changePct: 2.5,
              volume: 15000000,
              activeSignal: true,
              signal: 'G ACC',
              activeSignals: ['G ACC', 'BETA BREAKOUT'],
              buy1: 10150,
              stopLoss: 9800,
              target1: 10700,
              target2: 11200,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  try {
    const { result, source } = await fetchPrimaryScreener(true);
    assert.ok(result);
    assert.equal(result.totalScreened, 1);
    assert.ok(Array.isArray(result.signals));
    assert.equal(source, 'maxlong-official');

    if (result.signals.length > 0) {
      const sample = result.signals[0];
      assert.equal(sample.ticker, 'BBCA');
      assert.ok(sample.buyGrid);
      assert.ok(typeof sample.buyGrid.buy1 === 'number');
      assert.ok(typeof sample.buyGrid.stopLoss === 'number');
      assert.ok(typeof sample.buyGrid.target1 === 'number');
      assert.equal(sample.confluence?.isConfluence, true);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Fallback Chain Priority: stock quote falls back Maxlong -> Yahoo -> IDX Terminal when primary & Yahoo fail', async () => {
  const callOrder: string[] = [];
  const sampleDates = Array.from({ length: 25 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`);

  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/eod/history')) {
      callOrder.push('maxlong');
      return new Response(JSON.stringify({ ok: false }), { status: 503 });
    }
    if (urlStr.includes('finance.yahoo.com')) {
      callOrder.push('yahoo');
      return new Response('Yahoo unavailable', { status: 503 });
    }
    if (urlStr.includes('/api/ticker/SIDO')) {
      callOrder.push('idx-terminal');
      return new Response(
        JSON.stringify({
          technicals: {
            change: 8,
            change_pct: 2.4,
            latest: { date: '2026-03-25', open: 334, high: 342, low: 334, close: 342, volume: 10966600 },
            chart_data: {
              dates: sampleDates,
              open: sampleDates.map(() => 334),
              high: sampleDates.map(() => 342),
              low: sampleDates.map(() => 332),
              close: sampleDates.map((_, idx) => 330 + idx),
              volume: sampleDates.map(() => 10966600),
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const data = await fetchPrimaryStockData('SIDO');
    assert.deepEqual(callOrder, ['maxlong', 'yahoo', 'idx-terminal']);
    assert.equal(data.dataSource, 'idx-terminal-fallback');
    assert.equal(data.latestDate, '2026-03-25');
    assert.equal(data.bars?.length, 25);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Fallback Chain Priority: screener prioritizes Maxlong -> Yahoo before IDX Terminal', async () => {
  const callOrder: string[] = [];

  globalThis.fetch = async (url: any) => {
    const urlStr = getUrlString(url);
    if (urlStr.includes('/api/screener/max')) {
      callOrder.push('maxlong');
      return new Response(JSON.stringify({ ok: false }), { status: 503 });
    }
    if (urlStr.includes('finance.yahoo.com')) {
      if (!callOrder.includes('yahoo')) callOrder.push('yahoo');
      return new Response('Yahoo unavailable', { status: 503 });
    }
    if (urlStr.includes('/api/screener?limit=1000')) {
      callOrder.push('idx-terminal');
      return new Response(
        JSON.stringify({
          snapshotDate: '2026-12-01',
          totalRecords: 1,
          records: [
            {
              ticker: 'SIDO',
              price: 342,
              changePct: 2.4,
              volume: 10966600,
              activeSignal: true,
              signal: 'G ACC',
              activeSignals: ['G ACC'],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const { source, result } = await fetchPrimaryScreener(true);
    assert.deepEqual(callOrder, ['maxlong', 'yahoo', 'idx-terminal']);
    assert.equal(source, 'idx-terminal-fallback');
    assert.ok(result.signals.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
