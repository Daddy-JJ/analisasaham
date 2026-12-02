'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Layers,
  Sparkles,
  RefreshCw,
  Flame,
  BarChart3,
  ChevronRight,
} from 'lucide-react';
import { IdxBandarmologyData, formatIdrCompact } from '@/lib/idx-terminal';
import { formatDotNumber } from '@/lib/broksum-parser';
import { normalizeComparableTicker, shouldShowBandarmologyForTicker } from '@/lib/chat-context';
import { checkMarketDataStaleness, formatLotFromShares } from '@/lib/market-freshness';

const BROKSUM_CACHE_TTL_MS = 180_000;
const broksumCache = new Map<string, { data: IdxBandarmologyData; cachedAt: number }>();

async function requestLiveBroksum(
  ticker: string,
  forceRefresh: boolean,
  signal: AbortSignal
): Promise<IdxBandarmologyData> {
  const endpoint = forceRefresh
    ? `/api/broksum/live?ticker=${encodeURIComponent(ticker)}&refresh=true`
    : `/api/broksum/live?ticker=${encodeURIComponent(ticker)}`;
  const res = await fetch(
    endpoint,
    forceRefresh ? { signal, cache: 'no-store' } : { signal }
  );
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json?.data) {
    throw new Error(json?.message || 'Data tidak tersedia');
  }
  return json.data;
}

interface BandarmologyWidgetProps {
  currentTicker: string;
  onOpenBroksumModal: () => void;
  onAnalyzeWithAi: (prompt: string) => void;
  className?: string;
}

function BandarmologyWidgetComponent({
  currentTicker,
  onOpenBroksumModal,
  onAnalyzeWithAi,
  className = '',
}: BandarmologyWidgetProps) {
  const [data, setData] = useState<IdxBandarmologyData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const dataRef = useRef<IdxBandarmologyData | null>(null);
  dataRef.current = data;

  const cleanTicker = normalizeComparableTicker(currentTicker);

  const loadLiveBroksum = useCallback(async (ticker: string, forceRefresh = false) => {
    abortRef.current?.abort();
    setRefreshError(null);

    if (!ticker || !shouldShowBandarmologyForTicker(ticker)) {
      abortRef.current = null;
      setData(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    if (!forceRefresh) {
      const cached = broksumCache.get(ticker);
      if (cached && Date.now() - cached.cachedAt < BROKSUM_CACHE_TTL_MS) {
        abortRef.current = null;
        setData(cached.data);
        setError(null);
        setIsLoading(false);
        return;
      }
      broksumCache.delete(ticker);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    if (!forceRefresh) {
      setData(null);
    }
    setIsLoading(true);
    setError(null);

    try {
      const payload = await requestLiveBroksum(ticker, forceRefresh, controller.signal);
      if (controller.signal.aborted) return;
      broksumCache.delete(ticker);
      if (broksumCache.size >= 24) {
        const oldestKey = broksumCache.keys().next().value;
        if (oldestKey) broksumCache.delete(oldestKey);
      }
      broksumCache.set(ticker, { data: payload, cachedAt: Date.now() });
      setData(payload);
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      const msg = err?.message || 'Gagal memuat data live bandarmologi.';
      if (forceRefresh && dataRef.current) {
        setRefreshError(msg);
      } else {
        setError(msg);
        setData(null);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadLiveBroksum(cleanTicker);
    return () => {
      abortRef.current?.abort();
    };
  }, [cleanTicker, loadLiveBroksum]);

  if (!shouldShowBandarmologyForTicker(cleanTicker)) {
    return null;
  }

  if (isLoading && !data) {
    return (
      <div className={`h-full flex flex-col justify-between bg-terminal-900 border border-terminal-800 rounded-xl p-4 motion-safe:animate-pulse space-y-3 ${className}`}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-5 bg-terminal-800 rounded w-1/3"></div>
            <div className="h-4 bg-terminal-800 rounded w-1/4"></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="h-16 bg-terminal-800 rounded"></div>
            <div className="h-16 bg-terminal-800 rounded"></div>
            <div className="h-16 bg-terminal-800 rounded"></div>
          </div>
          <div className="h-24 bg-terminal-800 rounded"></div>
        </div>
        <div className="h-9 bg-terminal-800 rounded-lg"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`h-full flex flex-col justify-between bg-terminal-900/60 border border-terminal-800 rounded-xl p-4 text-xs text-slate-400 ${className}`}>
        <div>
          <div className="flex items-center justify-between pb-2 border-b border-terminal-800">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5 font-mono text-xs">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>BANDARMOLOGI & VOLUME EOD</span>
            </span>
            <button
              type="button"
              onClick={() => loadLiveBroksum(cleanTicker, true)}
              disabled={isLoading}
              className="min-h-[32px] px-2 text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 shrink-0 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${isLoading ? 'motion-safe:animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Coba Muat</span>
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400 leading-relaxed">
            {error || `Data Broker Summary EOD untuk ${cleanTicker} belum tersedia.`} Anda tetap dapat menempelkan screenshot tabel secara manual di tombol Broker Summary.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenBroksumModal}
          className="mt-4 w-full min-h-[36px] py-2 px-3 rounded-lg text-xs font-medium bg-terminal-800 hover:bg-terminal-700 text-slate-200 border border-terminal-700 transition-colors flex items-center justify-center gap-1.5"
        >
          <span>Buka Broker Summary Manual</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  const isAccumulation = data.bandarSide === 'ACCUMULATION';
  const isDistribution = data.bandarSide === 'DISTRIBUTION';
  const isForeignNetBuy = data.netForeignValue > 0;
  const isForeignNetSell = data.netForeignValue < 0;
  const broksumStaleness = checkMarketDataStaleness(data.date, new Date(), {
    cutoffHourWib: 22,
    maxAllowedLagDays: 0,
  });

  const volRatio = data.volume.ratio || 1;
  let volBadgeColor = 'text-cyan-400 bg-cyan-950/70 border-cyan-800/80';
  let volLabel = 'Normal';
  if (data.volume.signal === 'VOLUME_SURGE' || volRatio >= 1.5) {
    volBadgeColor = 'text-emerald-400 bg-emerald-950/70 border-emerald-700/80';
    volLabel = 'Surge';
  } else if (data.volume.signal === 'DRY' || volRatio <= 0.75) {
    volBadgeColor = 'text-amber-400 bg-amber-950/70 border-amber-800/80';
    volLabel = 'Dry (Sepi)';
  } else if (data.volume.signal === 'LOW') {
    volBadgeColor = 'text-rose-400 bg-rose-950/70 border-rose-800/80';
    volLabel = 'Rendah';
  }

  return (
    <section
      aria-label={`Bandarmologi dan volume ${cleanTicker}`}
      className={`h-full flex flex-col justify-between bg-terminal-900 border border-terminal-800 rounded-xl p-4 shadow-lg shadow-black/40 bandar-metrics-wrap ${className}`}
    >
      <div className="space-y-3.5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-terminal-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-md bg-amber-950/60 border border-amber-800/60 text-amber-400 shrink-0">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-xs font-mono text-slate-100 uppercase tracking-wide">
                  Bandarmologi & Volume
                </h3>
                {broksumStaleness.isStale ? (
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap bg-amber-950/80 text-amber-300 border border-amber-700/70 font-mono"
                    title={`Data Bandarmologi EOD terakhir ${data.date} tertunda ${broksumStaleness.tradingDaysBehind} hari bursa melewati batas 22:00 WIB`}
                  >
                    EOD Tertunda H-{broksumStaleness.tradingDaysBehind}
                  </span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap bg-emerald-950 text-emerald-400 border border-emerald-800/70 font-mono flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" aria-hidden="true"></span>
                    EOD Live
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                Data: <span className={`font-mono ${broksumStaleness.isStale ? 'text-amber-300 font-medium' : 'text-slate-300'}`}>{data.date}</span> • Sumber: IDX EOD Terminal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadLiveBroksum(cleanTicker, true)}
            disabled={isLoading}
            aria-label="Perbarui Data Bandarmologi"
            className="min-h-[32px] min-w-[32px] shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-terminal-800 rounded-lg transition-colors duration-150 disabled:opacity-50"
            title="Perbarui Data"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'motion-safe:animate-spin text-cyan-400' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {refreshError && (
          <div
            role="status"
            className="text-[10px] text-amber-300 bg-amber-950/60 border border-amber-700/60 rounded-lg px-2.5 py-1.5"
          >
            {refreshError}
          </div>
        )}

        {/* Row 1: Key 3 Metrics Cards (Container-query responsive) */}
        <div className="bandar-metrics-grid tabular-nums">
          {/* Card 1: Bandar Status */}
          <div className="bg-terminal-950/70 border border-terminal-800/90 rounded-lg p-2.5 flex flex-col justify-between">
            <div className="text-[10px] text-slate-400 flex items-center justify-between gap-1">
              <span>Arah Bandar</span>
              <span className="text-[9px] font-mono text-slate-400">
                Top 3/5: {data.brokerConcentrationPct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              {isAccumulation ? (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 border border-emerald-600 text-emerald-300 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> AKUMULASI
                </span>
              ) : isDistribution ? (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950 border border-rose-600 text-rose-300 flex items-center gap-1">
                  <TrendingDown className="w-3 h-3" /> DISTRIBUSI
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-300">
                  NETRAL
                </span>
              )}
            </div>
            <div className="text-xs font-mono font-bold mt-1.5 text-slate-200 truncate" title={formatIdrCompact(data.bandarValue)}>
              {formatIdrCompact(data.bandarValue)}
            </div>
          </div>

          {/* Card 2: Foreign Flow */}
          <div className="bg-terminal-950/70 border border-terminal-800/90 rounded-lg p-2.5 flex flex-col justify-between">
            <div className="text-[10px] text-slate-400 flex items-center justify-between">
              <span>Arus Asing</span>
              {data.foreignStreakLength > 1 && (
                <span className="text-[9px] font-mono text-amber-400 flex items-center gap-0.5 font-semibold">
                  <Flame className="w-2.5 h-2.5 text-amber-400" />
                  {data.foreignStreakLength}D {data.foreignStreakSide}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1 font-mono font-bold text-xs truncate">
              <span
                className={
                  isForeignNetBuy
                    ? 'text-emerald-400'
                    : isForeignNetSell
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }
              >
                {formatIdrCompact(data.netForeignValue)}
              </span>
            </div>
            <div className="text-[9px] text-slate-400 font-mono mt-1 truncate">
              Buy: {formatIdrCompact(data.foreignBuyValue).replace('+', '')}
            </div>
          </div>

          {/* Card 3: Volume Ratio */}
          <div className="bg-terminal-950/70 border border-terminal-800/90 rounded-lg p-2.5 flex flex-col justify-between">
            <div className="text-[10px] text-slate-400 flex items-center justify-between">
              <span>Volume (SMA 20)</span>
              <BarChart3 className="w-3 h-3 text-cyan-400" />
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="text-xs font-mono font-bold text-slate-100">
                {volRatio.toFixed(2).replace('.', ',')}x
              </span>
              <span className={`text-[9px] px-1 py-0.5 rounded border font-semibold ${volBadgeColor}`}>
                {volLabel}
              </span>
            </div>
            <div className="text-[9px] text-slate-400 font-mono mt-1">
              {formatDotNumber(formatLotFromShares(data.volume.latest))} lot
            </div>
          </div>
        </div>

        {/* Row 2: Top Buyers vs Top Sellers Micro Table */}
        <div className="bg-terminal-950/80 border border-terminal-800/80 rounded-lg p-2.5">
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            {/* Top Buyers */}
            <div>
              <div className="text-[10px] font-semibold text-emerald-400 pb-1 border-b border-terminal-850 flex items-center justify-between">
                <span>TOP BUYER</span>
                <span className="text-[9px] font-mono text-slate-400">AVG</span>
              </div>
              <div className="space-y-1 mt-1.5">
                {data.topBuyers.slice(0, 3).map((b, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-1 truncate">
                      <span className="text-slate-200 font-bold">{b.code}</span>
                      {b.isForeign && (
                        <span className="text-[8px] px-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                          F
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-emerald-400 font-medium">{formatDotNumber(b.avgPrice)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Sellers */}
            <div>
              <div className="text-[10px] font-semibold text-rose-400 pb-1 border-b border-terminal-850 flex items-center justify-between">
                <span>TOP SELLER</span>
                <span className="text-[9px] font-mono text-slate-400">AVG</span>
              </div>
              <div className="space-y-1 mt-1.5">
                {data.topSellers.slice(0, 3).map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-1 truncate">
                      <span className="text-slate-200 font-bold">{s.code}</span>
                      {s.isForeign && (
                        <span className="text-[8px] px-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                          F
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-rose-400 font-medium">{formatDotNumber(s.avgPrice)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Multi-day Akumulasi if available */}
        {data.multiday && (data.multiday.accumulators.length > 0 || data.multiday.distributors.length > 0) && (
          <div className="text-[10px] font-mono bg-terminal-950/40 p-2 rounded border border-terminal-850 flex items-center justify-between text-slate-300">
            <div className="truncate mr-2">
              <span className="text-emerald-400 font-semibold">5D Acc: </span>
              {data.multiday.accumulators.slice(0, 3).map((a) => a.code).join(', ')}
              {' • '}
              <span className="text-rose-400 font-semibold">Dist: </span>
              {data.multiday.distributors.slice(0, 3).map((d) => d.code).join(', ')}
            </div>
            <span className="text-slate-400 text-[9px] shrink-0">Multi-day</span>
          </div>
        )}
      </div>

      {/* Row 4: Action Footer */}
      <div className="flex items-center justify-between pt-3.5 gap-2">
        <button
          type="button"
          onClick={() =>
            onAnalyzeWithAi(
              `${cleanTicker} analisa mendalam aliran bandarmologi, top broker buyer/seller, dan konfirmasi volume terhadap tren harga saat ini`
            )
          }
          className="flex-1 min-h-[36px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-sm shadow-cyan-950 transition-all duration-150 motion-safe:active:scale-[0.98]"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          <span>Analisa Smart Money dengan AI</span>
        </button>

        <button
          type="button"
          onClick={onOpenBroksumModal}
          className="min-h-[36px] py-2 px-3 rounded-lg text-xs font-medium bg-terminal-800 hover:bg-terminal-700 text-slate-200 border border-terminal-700 transition-colors flex items-center gap-1 shrink-0 duration-150 motion-safe:active:scale-[0.98]"
          title="Buka detail tabel Broker Summary dan Orderbook"
        >
          <span>Detail</span>
          <ChevronRight className="w-3 h-3 text-slate-400" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

export default React.memo(BandarmologyWidgetComponent);
