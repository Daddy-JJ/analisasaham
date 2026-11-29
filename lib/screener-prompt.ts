import type { ScreenerItem } from './screener-engine';
import { formatDotNumber } from './broksum-parser';

export interface ScreenerSummaryPromptResult {
  prompt: string;
  tickers: string[];
  label: string;
}

/**
 * Builds a deterministic multi-stock screener summary prompt from the active filtered signals (max 5).
 */
export function buildScreenerSummaryPrompt(
  signals: ReadonlyArray<ScreenerItem>,
  filterLabel = 'Semua'
): ScreenerSummaryPromptResult {
  const normalizedFilter = filterLabel.trim() || 'Semua';
  const label =
    normalizedFilter === 'Semua' || normalizedFilter === 'ALL'
      ? 'Screener MaX V7.30'
      : `Screener MaX V7.30 (${normalizedFilter})`;

  const top5 = signals.slice(0, 5);
  if (top5.length === 0) {
    return { prompt: '', tickers: [], label };
  }

  const summaryText = top5
    .map((s, idx) => {
      const sign = s.changePercent >= 0 ? '+' : '';
      const confBadge = s.confluence?.isConfluence ? ` [🔥 ${s.confluence.label}]` : '';
      const slPct = formatDotNumber(s.buyGrid.slPercent || 0, 1);
      const tp1Pct = formatDotNumber(s.buyGrid.tp1Percent || 0, 1);
      const tp2Pct = formatDotNumber(s.buyGrid.tp2Percent || 0, 1);
      const rr2 = s.buyGrid.rewardRiskTp2 || '1:3.0';

      return (
        `${idx + 1}. **${s.ticker}** (Rp ${formatDotNumber(s.price)}, ${sign}${formatDotNumber(s.changePercent, 2)}%) ` +
        `- Sinyal: ${s.signal}${confBadge} (RVOL: ${formatDotNumber(s.rvol, 2)}x, RSI: ${formatDotNumber(s.rsi14, 1)}, ` +
        `Buy 1: ${formatDotNumber(s.buyGrid.buy1)}, SL: ${formatDotNumber(s.buyGrid.stopLoss)} [${slPct}%], ` +
        `TP1: ${formatDotNumber(s.buyGrid.target1)} [+${tp1Pct}%, R:R ${s.buyGrid.rewardRisk}], ` +
        `TP2: ${formatDotNumber(s.buyGrid.target2)} [+${tp2Pct}%, R:R ${rr2}])`
      );
    })
    .join('\n');

  const filterNote =
    normalizedFilter === 'Semua' || normalizedFilter === 'ALL'
      ? 'Fokus G ACC, Breakout, dan Gamma'
      : `Filter Aktif: ${normalizedFilter}`;

  const prompt =
    `Berikut hasil screening harian MaX V7.30 dari Radar Saham BEI (${filterNote}):\n\n` +
    `${summaryText}\n\n` +
    `Berikan rangkuman analisis pasar, evaluasi rasio Risk to Reward (R:R) dari Stop Loss dan Target masing-masing emiten, ` +
    `urutkan prioritas saham yang paling prospektif, serta berikan rekomendasi strategi trading plan MaX untuk saham peringkat pertama.`;

  return {
    prompt,
    tickers: top5.map((s) => s.ticker),
    label,
  };
}
