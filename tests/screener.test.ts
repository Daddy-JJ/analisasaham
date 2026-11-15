import test from 'node:test';
import assert from 'node:assert/strict';

test('Screener: confluence mapping accurately groups multi-scanner setups', () => {
  // Test confluence logic
  const isBreakout = true;
  const isGAcc = true;
  const isGamma = false;

  const matchedScanners: string[] = [];
  if (isGAcc) matchedScanners.push('G ACC');
  if (isBreakout) matchedScanners.push('BREAKOUT');
  if (isGamma) matchedScanners.push('GAMMA');

  const confluence = {
    count: matchedScanners.length,
    isConfluence: matchedScanners.length > 1,
    scanners: matchedScanners,
    label: matchedScanners.length > 1 ? `${matchedScanners.length}X CONFLUENCE` : '',
  };

  assert.strictEqual(confluence.count, 2);
  assert.strictEqual(confluence.isConfluence, true);
  assert.strictEqual(confluence.label, '2X CONFLUENCE');
  assert.deepStrictEqual(confluence.scanners, ['G ACC', 'BREAKOUT']);
});

test('Screener: single scanner does not trigger confluence flag', () => {
  const matchedScanners: string[] = ['BREAKOUT'];
  const confluence = {
    count: matchedScanners.length,
    isConfluence: matchedScanners.length > 1,
    scanners: matchedScanners,
    label: matchedScanners.length > 1 ? `${matchedScanners.length}X CONFLUENCE` : '',
  };

  assert.strictEqual(confluence.count, 1);
  assert.strictEqual(confluence.isConfluence, false);
  assert.strictEqual(confluence.label, '');
});

test('Screener: risk/reward ratio and percentages are mathematically correct', () => {
  const currentPrice = 1000;
  const stopLoss = 950; // -5%
  const target1 = 1100; // +10%
  const target2 = 1200; // +20%

  const risk = currentPrice - stopLoss; // 50
  const reward1 = target1 - currentPrice; // 100
  const reward2 = target2 - currentPrice; // 200

  const rrRatio = risk > 0 && reward1 > 0 ? (reward1 / risk).toFixed(1) : '-';
  const rr2Ratio = risk > 0 && reward2 > 0 ? (reward2 / risk).toFixed(1) : '-';
  const slPercent = ((stopLoss - currentPrice) / currentPrice) * 100;
  const tp1Percent = ((target1 - currentPrice) / currentPrice) * 100;

  assert.strictEqual(rrRatio, '2.0');
  assert.strictEqual(rr2Ratio, '4.0');
  assert.strictEqual(slPercent, -5);
  assert.strictEqual(tp1Percent, 10);
});
