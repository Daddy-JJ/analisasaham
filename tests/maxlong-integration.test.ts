import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTickerForMaxlong,
  fetchPrimaryStockData,
  fetchPrimaryBroksum,
  fetchPrimaryScreener,
} from '../lib/maxlong-client';

test('Maxlong Ticker Normalization: correctly maps indices and clean tickers', () => {
  assert.equal(normalizeTickerForMaxlong('^JKSE'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('IHSG'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('COMPOSITE'), 'IHSG');
  assert.equal(normalizeTickerForMaxlong('BBCA.JK'), 'BBCA');
  assert.equal(normalizeTickerForMaxlong('bbca.jk'), 'BBCA');
  assert.equal(normalizeTickerForMaxlong('TLKM'), 'TLKM');
  assert.equal(normalizeTickerForMaxlong('^NVDA'), 'NVDA');
});

test('Maxlong Primary Market Data: fetches or falls back with valid StockQuoteData', async () => {
  const data = await fetchPrimaryStockData('BBCA');
  assert.ok(data);
  assert.equal(data.tickerClean, 'BBCA');
  assert.ok(typeof data.price === 'number' && data.price > 0);
  assert.ok(Array.isArray(data.bars) && data.bars.length >= 20);
  assert.ok(data.dataSource === 'maxlong-official' || data.dataSource === 'yahoo-fallback');
});

test('Maxlong Primary Market Data: handles IHSG composite index', async () => {
  const data = await fetchPrimaryStockData('IHSG');
  assert.ok(data);
  assert.equal(data.tickerClean, 'IHSG');
  assert.ok(typeof data.price === 'number' && data.price > 0);
  assert.ok(data.dataSource === 'maxlong-official' || data.dataSource === 'yahoo-fallback');
});

test('Maxlong Primary Broksum: fetches live broksum & bandarmology data', async () => {
  const result = await fetchPrimaryBroksum('BBCA');
  assert.ok(result);
  assert.ok(result.data);
  assert.equal(result.data.ticker, 'BBCA');
  assert.ok(typeof result.data.bandarValue === 'number');
  assert.ok(Array.isArray(result.data.topBuyers));
  assert.ok(Array.isArray(result.data.topSellers));
  assert.ok(typeof result.broksumText === 'string' && result.broksumText.length > 0);
  assert.ok(result.source === 'maxlong-official' || result.source === 'idx-terminal-fallback');
});

test('Maxlong Primary Screener: fetches 945 universe and maps buy grid & confluence', async () => {
  const { result, source } = await fetchPrimaryScreener(true);
  assert.ok(result);
  assert.ok(typeof result.totalScreened === 'number' && result.totalScreened > 0);
  assert.ok(Array.isArray(result.signals));
  assert.ok(source === 'maxlong-official' || source.includes('fallback'));

  if (result.signals.length > 0) {
    const sample = result.signals[0];
    assert.ok(sample.ticker);
    assert.ok(sample.signal);
    assert.ok(sample.buyGrid);
    assert.ok(typeof sample.buyGrid.buy1 === 'number');
    assert.ok(typeof sample.buyGrid.stopLoss === 'number');
    assert.ok(typeof sample.buyGrid.target1 === 'number');
  }
});
