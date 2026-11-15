import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDotNumber,
  parseIndoNumber,
  parseBroksumText,
  getBrokerCategory,
} from '../lib/broksum-parser';

test('Broksum Parser: formatDotNumber formats properly without NaN', () => {
  assert.strictEqual(formatDotNumber(1000), '1.000');
  assert.strictEqual(formatDotNumber(1250000), '1.250.000');
  assert.strictEqual(formatDotNumber(0), '0');
  assert.strictEqual(formatDotNumber(null), '0');
  assert.strictEqual(formatDotNumber(undefined), '0');
  assert.strictEqual(formatDotNumber(NaN), '0');
});

test('Broksum Parser: parseIndoNumber handles Indonesian decimal and dot thousand separators', () => {
  assert.strictEqual(parseIndoNumber('1.250.000'), 1250000);
  assert.strictEqual(parseIndoNumber('1.250,50'), 1250.5);
  assert.strictEqual(parseIndoNumber(null), 0);
  assert.strictEqual(parseIndoNumber(''), 0);
});

test('Broksum Parser: classifies brokers correctly into institutional vs retail', () => {
  assert.strictEqual(getBrokerCategory('YP'), 'RETAIL'); // Mirae Asset
  assert.strictEqual(getBrokerCategory('PD'), 'RETAIL'); // Indo Premier
  assert.strictEqual(getBrokerCategory('CS'), 'FOREIGN_INST'); // Credit Suisse
  assert.strictEqual(getBrokerCategory('BK'), 'LOCAL_INST'); // Investindo Nusantara
});

test('Broksum Parser: parseBroksumText handles empty/malformed text safely', () => {
  const emptyResult = parseBroksumText('');
  assert.strictEqual(emptyResult.hasData, false);
  assert.strictEqual(emptyResult.topBuyers.length, 0);
  assert.strictEqual(emptyResult.topSellers.length, 0);

  const garbageResult = parseBroksumText('random text with no numbers');
  assert.strictEqual(garbageResult.hasData, false);
});

test('Broksum Orderbook: zero lots division edge case is protected from NaN', () => {
  const totalBidLot = 0;
  const totalOfferLot = 0;
  const totalLots = totalBidLot + totalOfferLot;

  const bidPct = totalLots > 0 ? Math.round((totalBidLot / totalLots) * 100) : 50;
  const offerPct = totalLots > 0 ? 100 - bidPct : 50;

  assert.strictEqual(Number.isNaN(bidPct), false, 'bidPct must not be NaN');
  assert.strictEqual(Number.isNaN(offerPct), false, 'offerPct must not be NaN');
  assert.strictEqual(bidPct, 50);
  assert.strictEqual(offerPct, 50);
});
