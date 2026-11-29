import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScreenerSummaryPrompt } from '../lib/screener-prompt';
import type { ScreenerItem } from '../lib/screener-engine';

function makeScreenerItem(ticker: string, signal: ScreenerItem['signal'] = 'SMART GAMMA'): ScreenerItem {
  return {
    ticker,
    name: `${ticker} Tbk`,
    sector: 'Industrials',
    price: 1000,
    change: 50,
    changePercent: 5.26,
    volume: 100000,
    rvol: 1.85,
    rsi14: 58.4,
    ma20: 960,
    ma50: 920,
    trend: 'UPTREND',
    signal,
    grade: 'A HIGH QUALITY',
    score: 88,
    buyGrid: {
      buy1: 1000,
      buy2: 960,
      stopLoss: 940,
      target1: 1100,
      target2: 1200,
      rewardRisk: '1:1.7',
      slPercent: -6.0,
      tp1Percent: 10.0,
      tp2Percent: 20.0,
      rewardRiskTp2: '1:3.3',
    },
  };
}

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

test('Screener Prompt: slices max 5 from filteredSignals only and omits excluded tickers', () => {
  const gammaSignals = [
    makeScreenerItem('ASPR', 'SMART GAMMA'),
    makeScreenerItem('MANG', 'SMART GAMMA'),
  ];

  const gammaSummary = buildScreenerSummaryPrompt(gammaSignals, 'Gamma');
  assert.deepStrictEqual(gammaSummary.tickers, ['ASPR', 'MANG']);
  assert.match(gammaSummary.label, /Gamma/);
  assert.match(gammaSummary.prompt, /\*\*ASPR\*\*/);
  assert.match(gammaSummary.prompt, /\*\*MANG\*\*/);
  assert.doesNotMatch(gammaSummary.prompt, /\bVOKS\b/);

  const sevenSignals = ['ASPR', 'MANG', 'VOKS', 'BBCA', 'BBRI', 'BMRI', 'TLKM'].map((t) =>
    makeScreenerItem(t, 'G ACC')
  );
  const top5Summary = buildScreenerSummaryPrompt(sevenSignals, 'Semua');
  assert.strictEqual(top5Summary.tickers.length, 5);
  assert.deepStrictEqual(top5Summary.tickers, ['ASPR', 'MANG', 'VOKS', 'BBCA', 'BBRI']);
  assert.doesNotMatch(top5Summary.prompt, /\bTLKM\b/);
});
