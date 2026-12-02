'use client';

import React from 'react';
import { StockQuoteData } from '@/lib/yahoo-finance';
import { formatDotNumber } from '@/lib/broksum-parser';
import { checkMarketDataStaleness, formatLotFromShares } from '@/lib/market-freshness';
import { Activity, Target, TrendingUp, ArrowUpRight, ArrowDownRight, Compass, RefreshCw } from 'lucide-react';

interface TradingPlanCardProps {
  stockData: StockQuoteData | null;
  isLoadingData: boolean;
  onAnalyze: (prompt: string) => void;
  onViewWaveChart?: () => void;
  onRefresh?: () => void;
  isSplitView?: boolean;
  className?: string;
}

function TradingPlanCardComponent({
  stockData,
  isLoadingData,
  onAnalyze,
  onViewWaveChart,
  onRefresh,
  isSplitView = false,
  className = '',
}: TradingPlanCardProps) {
  if (isLoadingData && !stockData) {
    return (
      <div className={`h-full flex flex-col justify-between bg-terminal-900 border border-terminal-800 rounded-xl p-4 motion-safe:animate-pulse ${className}`}>
        <div>
          <div className="h-6 bg-terminal-800 rounded w-1/3 mb-4"></div>
          <div className="h-10 bg-terminal-800 rounded w-1/2 mb-6"></div>
          <div className="space-y-3">
            <div className="h-4 bg-terminal-800 rounded w-full"></div>
            <div className="h-4 bg-terminal-800 rounded w-5/6"></div>
            <div className="h-4 bg-terminal-800 rounded w-4/6"></div>
          </div>
        </div>
        <div className="space-y-2 pt-4">
          <div className="h-9 bg-terminal-800 rounded-lg w-full"></div>
          <div className="h-9 bg-terminal-800 rounded-lg w-full"></div>
        </div>
      </div>
    );
  }

  if (!stockData) {
    return (
      <div className={`h-full flex flex-col items-center justify-center bg-terminal-900/60 border border-dashed border-terminal-800 rounded-xl p-6 text-center ${className}`}>
        <Compass className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-300">Belum ada emiten dipilih</p>
        <p className="text-xs text-slate-400 mt-1">
          Ketik ticker di atas (contoh: <span className="text-cyan-400 font-mono">BBCA</span>, <span className="text-cyan-400 font-mono">TLKM</span>, atau <span className="text-cyan-400 font-mono">IHSG</span>) untuk memuat data live.
        </p>
      </div>
    );
  }

  const isPositive = stockData.change >= 0;
  const isIHSG = stockData.tickerClean === 'IHSG';

  // Evaluate RSI State
  const rsi = stockData.rsi14;
  let rsiLabel = 'Netral';
  let rsiColor = 'text-slate-300';
  if (rsi !== undefined) {
    if (rsi >= 70) {
      rsiLabel = 'Overbought';
      rsiColor = 'text-rose-400';
    } else if (rsi <= 30) {
      rsiLabel = 'Oversold';
      rsiColor = 'text-emerald-400';
    } else if (rsi >= 50) {
      rsiLabel = 'Bullish Bias';
      rsiColor = 'text-cyan-400';
    } else {
      rsiLabel = 'Bearish Bias';
      rsiColor = 'text-amber-400';
    }
  }

  // Trend vs MA
  const aboveMA20 = stockData.ma20 ? stockData.price >= stockData.ma20 : null;
  const aboveMA50 = stockData.ma50 ? stockData.price >= stockData.ma50 : null;
  const aboveMA200 = stockData.ma200 ? stockData.price >= stockData.ma200 : null;
  const staleness = checkMarketDataStaleness(stockData.latestDate, new Date(), {
    cutoffHourWib: stockData.dataSource === 'yahoo-fallback' ? 18 : 22,
    maxAllowedLagDays: 0,
  });

  return (
    <section
      aria-label={`Detail emiten ${stockData.tickerClean}`}
      className={`h-full flex flex-col justify-between bg-terminal-900 border border-terminal-800 rounded-xl p-4 shadow-lg shadow-black/40 detail-card-wrap ${className}`}
    >
      <div>
        {/* Header Info */}
        <div className="flex items-start justify-between gap-2 border-b border-terminal-800/80 pb-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold font-mono text-slate-100">{stockData.tickerClean}</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-terminal-800 text-slate-300 border border-terminal-700">
                {stockData.symbol}
              </span>
              {staleness.isStale && (
                <span
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap bg-amber-950/80 text-amber-300 border border-amber-700/70"
                  title={`Data terakhir ${stockData.latestDate} tertunda ${staleness.tradingDaysBehind} hari bursa dari tanggal WIB hari ini`}
                >
                  Data Tertunda H-{staleness.tradingDaysBehind}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{stockData.name}</p>
          </div>
          <div className="flex items-start gap-2 shrink-0">
            <div className="text-right tabular-nums">
              <div className="text-lg font-bold font-mono text-slate-100">
                {stockData.price != null
                  ? isIHSG
                    ? stockData.price.toFixed(2).replace('.', ',')
                    : `Rp ${formatDotNumber(stockData.price)}`
                  : '-'}
              </div>
              <div
                className={`flex items-center justify-end gap-1 text-xs font-mono font-medium mt-0.5 ${
                  isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {isPositive ? '+' : ''}
                  {stockData.change != null
                    ? isIHSG
                      ? stockData.change.toFixed(2).replace('.', ',')
                      : formatDotNumber(stockData.change)
                    : '0'}
                  {' '}({stockData.changePercent != null ? (isPositive ? `+${stockData.changePercent.toFixed(2).replace('.', ',')}` : stockData.changePercent.toFixed(2).replace('.', ',')) : '0'}%)
                </span>
              </div>
            </div>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isLoadingData}
                aria-label={`Perbarui data harga ${stockData.tickerClean}`}
                title="Perbarui Data Harga (Bypass Cache)"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-terminal-800 rounded-lg transition-colors duration-150 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingData ? 'motion-safe:animate-spin text-cyan-400' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>

        {/* Container-Aware Body: 1 col when narrow, 2 cols when >= 560px */}
        <div className="detail-card-grid mt-3">
          <div className="space-y-3 min-w-0">
            {/* Intraday Stats Grid */}
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
              <div className="bg-terminal-950/60 p-2 rounded-lg border border-terminal-800/60">
                <span className="text-slate-400 block text-[10px]">Rentang Hari Ini</span>
                <span className="text-slate-200">
                  {stockData.low != null ? formatDotNumber(stockData.low) : '-'} - {stockData.high != null ? formatDotNumber(stockData.high) : '-'}
                </span>
              </div>
              <div className="bg-terminal-950/60 p-2 rounded-lg border border-terminal-800/60">
                <span className="text-slate-400 block text-[10px]">52-Week Range</span>
                <span className="text-slate-200">
                  {stockData.fiftyTwoWeekLow != null ? formatDotNumber(stockData.fiftyTwoWeekLow) : '-'} - {stockData.fiftyTwoWeekHigh != null ? formatDotNumber(stockData.fiftyTwoWeekHigh) : '-'}
                </span>
              </div>
              <div className="bg-terminal-950/60 p-2 rounded-lg border border-terminal-800/60">
                <span className="text-slate-400 block text-[10px]">Volume Terakhir</span>
                <span className="text-slate-200">{stockData.volume != null ? `${formatDotNumber(formatLotFromShares(stockData.volume))} lot` : '-'}</span>
              </div>
              <div className="bg-terminal-950/60 p-2 rounded-lg border border-terminal-800/60">
                <span className="text-slate-400 block text-[10px]">Vol Ratio (vs MA20)</span>
                <span className={`font-semibold ${stockData.volumeRatio && stockData.volumeRatio > 1.5 ? 'text-emerald-400' : 'text-slate-200'}`}>
                  {stockData.volumeRatio ? `${stockData.volumeRatio.toFixed(2).replace('.', ',')}x` : 'N/A'}
                </span>
              </div>
            </div>

            {/* Technical Indicators */}
            <div className="space-y-2 pt-2.5 border-t border-terminal-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" /> RSI (14 Period):
                </span>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-mono text-slate-200">{rsi !== undefined ? rsi.toString().replace('.', ',') : 'N/A'}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-medium bg-terminal-800 ${rsiColor}`}>
                    {rsiLabel}
                  </span>
                </div>
              </div>

              {/* RSI Bar Visual */}
              {rsi !== undefined && (
                <div className="w-full bg-terminal-950 rounded-full h-1.5 overflow-hidden flex">
                  <div
                    className={`h-full transition-all ${
                      rsi >= 70 ? 'bg-rose-500' : rsi <= 30 ? 'bg-emerald-500' : 'bg-cyan-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, rsi))}%` }}
                  ></div>
                </div>
              )}

              {/* Moving Average Checklist */}
              <div className="grid grid-cols-3 gap-1.5 pt-1.5 text-[11px] font-mono text-center tabular-nums">
                <div className={`p-1.5 rounded-lg border ${aboveMA20 ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'bg-rose-950/30 border-rose-800/50 text-rose-300'}`}>
                  <span className="block text-[9px] text-slate-400">MA20</span>
                  {stockData.ma20 ? formatDotNumber(stockData.ma20) : '-'}
                </div>
                <div className={`p-1.5 rounded-lg border ${aboveMA50 ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'bg-rose-950/30 border-rose-800/50 text-rose-300'}`}>
                  <span className="block text-[9px] text-slate-400">MA50</span>
                  {stockData.ma50 ? formatDotNumber(stockData.ma50) : '-'}
                </div>
                <div className={`p-1.5 rounded-lg border ${aboveMA200 ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'bg-rose-950/30 border-rose-800/50 text-rose-300'}`}>
                  <span className="block text-[9px] text-slate-400">MA200</span>
                  {stockData.ma200 ? formatDotNumber(stockData.ma200) : '-'}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Launch Buttons for this Stock */}
          <div className="detail-card-actions pt-3 border-t border-terminal-800/80 space-y-2 flex flex-col justify-center">
            {onViewWaveChart && (
              <button
                type="button"
                onClick={onViewWaveChart}
                className="w-full min-h-[36px] flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md shadow-purple-950/40 transition-all duration-150 motion-safe:active:scale-[0.98] border border-purple-500/30"
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSplitView ? 'Perbesar Chart Wave (1-2-3-4-5)' : 'Plot Proyeksi Wave (1-2-3-4-5)'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onAnalyze(`${stockData.tickerClean} fase 1 wave count invalidation`)}
              className="w-full min-h-[36px] flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-950/40 transition-colors duration-150 motion-safe:active:scale-[0.98]"
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mulai Analisa Wave {stockData.tickerClean}</span>
            </button>

            <button
              type="button"
              onClick={() => onAnalyze(`${stockData.tickerClean} fase 4: langsung buat actionable trading plan tabel entry zone, stop loss, tp1, tp2, r/r (fokus to the point, jangan ulang fase 1-3)`)}
              className="w-full min-h-[36px] flex items-center justify-center gap-2 py-1.5 px-3 text-xs font-medium rounded-lg bg-terminal-800 hover:bg-terminal-700 text-slate-200 transition-colors duration-150 motion-safe:active:scale-[0.98]"
            >
              <Target className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
              <span>Buat Trading Plan (Entry & SL)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 pt-2 border-t border-terminal-800/60 text-[10px] text-slate-400 text-center">
        Data realtime/EOD diperbarui:{' '}
        <span className={staleness.isStale ? 'text-amber-300 font-medium' : ''}>{stockData.latestDate}</span>{' '}
        via {stockData.dataSource === 'maxlong-official'
          ? 'Maxlong Official'
          : stockData.dataSource === 'idx-terminal-fallback'
            ? 'IDX EOD Terminal'
            : 'Yahoo Finance'}
      </div>
    </section>
  );
}

export default React.memo(TradingPlanCardComponent);
