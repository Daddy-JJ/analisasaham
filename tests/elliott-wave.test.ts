import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateElliottWaveProjections,
  calculateStopLossPercent,
  formatStopLossPercent,
  formatChartPriceTick,
  computeInitialVisibleLogicalRange,
  type BarData,
} from '../lib/elliott-wave';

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

test('Elliott Wave: fresh breakout at latest bar projects anticipated Wave 2 pullback without zero drop collapse', () => {
  const bars: BarData[] = [];
  const baseDate = new Date('2026-01-01');

  // Continuous rally where the peak P1 occurs at the very last bar
  for (let i = 0; i < 40; i++) {
    const d = new Date(baseDate);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const price = 1000 + i * 25; // Continuous rise from 1000 to 1975

    bars.push({
      time: dateStr,
      open: price - 5,
      high: price + 10,
      low: price - 10,
      close: price,
      volume: 20000,
    });
  }

  const latestPrice = bars[bars.length - 1].close;
  const analysis = calculateElliottWaveProjections(bars, 'BREAKOUT', latestPrice);

  assert.ok(analysis, 'Analysis should succeed on fresh breakout');
  assert.equal(analysis.activeWave, 'WAVE_1_ORIGIN', 'Active wave should be WAVE_1_ORIGIN when peak is on latest bar');
  assert.ok(analysis.p2.price < analysis.p1.price, 'P2 price must be lower than P1 peak (Wave 2 pullback)');
  assert.ok(analysis.p2.isProjected, 'P2 should be marked as projected');
  assert.ok(analysis.wave1Length > 0, 'Wave 1 length must be positive');
  assert.ok(analysis.p3.price > analysis.p1.price, 'Wave 3 target must exceed Wave 1 peak');
});

test('Elliott Wave Chart: formatChartPriceTick hides non-positive prices and formats Indonesian thousands', () => {
  assert.strictEqual(formatChartPriceTick(-40), '');
  assert.strictEqual(formatChartPriceTick(0), '');
  assert.strictEqual(formatChartPriceTick(0.4), '');
  assert.strictEqual(formatChartPriceTick(0.5), '1');
  assert.strictEqual(formatChartPriceTick(Number.NaN), '');
  assert.strictEqual(formatChartPriceTick(Number.POSITIVE_INFINITY), '');
  assert.strictEqual(formatChartPriceTick(86), '86');
  assert.strictEqual(formatChartPriceTick(1234.6), '1.235');
  assert.strictEqual(formatChartPriceTick(7250.2), '7.250');
});

test('Elliott Wave Chart: computeInitialVisibleLogicalRange frames active wave and right margin for long history', () => {
  const barTimes = Array.from({ length: 850 }, (_, i) => `2024-01-${String((i % 28) + 1).padStart(2, '0')}`);
  barTimes[740] = '2026-06-01';

  const desktopRange = computeInitialVisibleLogicalRange({
    totalHistoricalBars: 850,
    projectedBarsCount: 37,
    p0Time: '2026-06-01',
    barTimes,
    chartWidthPx: 930,
  });

  assert.ok(desktopRange.from >= 630 && desktopRange.from <= 724, `Expected focused from index, got ${desktopRange.from}`);
  assert.ok(desktopRange.to > 886 + 12, `Expected right margin beyond last projected bar 886, got ${desktopRange.to}`);

  const mobileRange = computeInitialVisibleLogicalRange({
    totalHistoricalBars: 850,
    projectedBarsCount: 37,
    p0Time: '2026-06-01',
    barTimes,
    chartWidthPx: 360,
  });

  assert.ok(mobileRange.from >= desktopRange.from, 'Mobile should frame tighter or equal lookback');
  assert.ok(mobileRange.to > 886 + 12, 'Mobile should keep right label margin');

  // Short history (< 85 bars)
  const shortTimes = Array.from({ length: 40 }, (_, i) => `2026-10-${String((i % 28) + 1).padStart(2, '0')}`);
  const shortRange = computeInitialVisibleLogicalRange({
    totalHistoricalBars: 40,
    projectedBarsCount: 37,
    p0Time: shortTimes[5],
    barTimes: shortTimes,
    chartWidthPx: 900,
  });
  assert.strictEqual(shortRange.from, 0);
  assert.ok(shortRange.to > 76);

  // Missing p0Time, very recent p0Time, and zero width fallback
  const recentRange = computeInitialVisibleLogicalRange({
    totalHistoricalBars: 850,
    projectedBarsCount: 37,
    p0Time: barTimes[845],
    barTimes,
    chartWidthPx: 0,
  });
  assert.ok(recentRange.from >= 630 && recentRange.from <= 845);
  assert.ok(recentRange.to > 886);

  const missingP0Range = computeInitialVisibleLogicalRange({
    totalHistoricalBars: 850,
    projectedBarsCount: 37,
    p0Time: '1999-01-01',
    barTimes,
    chartWidthPx: 930,
  });
  assert.strictEqual(missingP0Range.from, 850 - 155);
});

test('Elliott Wave SL%: computes and formats signed Stop Loss percentage relative to updated price', () => {
  // SL below current price: ((3639 - 4000) / 4000) * 100 = -9.025%
  const pctBelow = calculateStopLossPercent(4000, 3639);
  assert.ok(pctBelow !== null);
  assert.ok(Math.abs(pctBelow - -9.025) < 1e-6);
  assert.strictEqual(formatStopLossPercent(4000, 3639), '-9,0%');

  // Exact -5.0%
  assert.strictEqual(calculateStopLossPercent(5000, 4750), -5);
  assert.strictEqual(formatStopLossPercent(5000, 4750), '-5,0%');

  // Breakdown case (SL above current price): ((3639 - 3500) / 3500) * 100 = +3.9714%
  const pctAbove = calculateStopLossPercent(3500, 3639);
  assert.ok(pctAbove !== null && pctAbove > 3.9 && pctAbove < 4.0);
  assert.strictEqual(formatStopLossPercent(3500, 3639), '+4,0%');

  // Equal case
  assert.strictEqual(calculateStopLossPercent(3639, 3639), 0);
  assert.strictEqual(formatStopLossPercent(3639, 3639), '0,0%');

  // Invalid / zero / non-finite edge cases
  assert.strictEqual(calculateStopLossPercent(0, 3639), null);
  assert.strictEqual(calculateStopLossPercent(-100, 3639), null);
  assert.strictEqual(calculateStopLossPercent(4000, 0), null);
  assert.strictEqual(calculateStopLossPercent(Number.NaN, 3639), null);
  assert.strictEqual(formatStopLossPercent(0, 3639), '');
});
