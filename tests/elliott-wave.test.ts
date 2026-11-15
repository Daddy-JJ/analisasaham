import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateElliottWaveProjections, type BarData } from '../lib/elliott-wave';

test('Elliott Wave: calculates valid impulse projections on normal uptrend', () => {
  const bars: BarData[] = [];
  const baseDate = new Date('2026-01-01');
  
  // Create 40 bars with a clear higher-low, higher-high pattern
  for (let i = 0; i < 40; i++) {
    const d = new Date(baseDate);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    
    // Wave 1 up from 1000 to 1500, then Wave 2 pull to 1200, then trending to 1400
    let price = 1000;
    if (i <= 15) {
      price = 1000 + i * 33; // ~1500 at bar 15
    } else if (i <= 25) {
      price = 1500 - (i - 15) * 30; // ~1200 at bar 25
    } else {
      price = 1200 + (i - 25) * 20; // ~1500 at bar 40
    }

    bars.push({
      time: dateStr,
      open: price - 5,
      high: price + 15,
      low: price - 15,
      close: price,
      volume: 10000 + i * 100,
    });
  }

  const analysis = calculateElliottWaveProjections(bars, 'TEST', bars[bars.length - 1].close);
  assert.ok(analysis, 'Analysis should not be null');
  assert.strictEqual(analysis.ticker, 'TEST');
  assert.ok(analysis.p1.price > analysis.p0.price, 'P1 should be greater than P0');
  assert.ok(analysis.p3.price > analysis.p2.price, 'P3 projection should be greater than P2');
  assert.ok(analysis.wave1Length > 50, 'Wave 1 length should be substantial');
  assert.ok(analysis.riskRewardRatio.includes('1 :'), 'Risk/reward should have 1 : X format');
});

test('Elliott Wave: downtrend guard prevents wave collapse to 1 IDR', () => {
  const bars: BarData[] = [];
  const baseDate = new Date('2026-01-01');

  // Continuous steep downtrend (price falling from 5000 down to 2000)
  for (let i = 0; i < 40; i++) {
    const d = new Date(baseDate);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const price = 5000 - i * 75;

    bars.push({
      time: dateStr,
      open: price + 20,
      high: price + 30,
      low: price - 20,
      close: price,
      volume: 50000,
    });
  }

  const currentPrice = bars[bars.length - 1].close;
  const analysis = calculateElliottWaveProjections(bars, 'FALL', currentPrice);

  assert.ok(analysis, 'Analysis should succeed even in downtrend');
  // Check that wave1Length is NOT 1
  assert.ok(
    analysis.wave1Length >= Math.max(5, Math.round(currentPrice * 0.03)),
    `Wave 1 length should be at least 3% of current price (${currentPrice * 0.03}), got ${analysis.wave1Length}`
  );
  // Check that P3 target is realistically higher than P2
  const p3Spread = analysis.p3.price - analysis.p2.price;
  assert.ok(p3Spread > 20, `P3 target spread should be realistic (>20 IDR), got ${p3Spread}`);
});
