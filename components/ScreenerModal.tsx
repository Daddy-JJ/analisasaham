'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Filter,
  Sparkles,
  ShieldAlert,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Compass,
  CheckCircle,
} from 'lucide-react';
import { ScreenerResult } from '@/lib/screener-engine';
import { formatDotNumber } from '@/lib/broksum-parser';
import { buildScreenerSummaryPrompt } from '@/lib/screener-prompt';
import { useModalDialog } from './useModalDialog';
import IconTile from './IconTile';

interface ScreenerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAndAnalyze: (ticker: string) => void;
  onAnalyzeScreener: (prompt: string, tickers: string[], filterLabel: string) => void;
}

const FILTER_LABELS: Record<string, string> = {
  ALL: 'Semua',
  CONFLUENCE: 'Confluence',
  G_ACC: 'G ACC',
  BREAKOUT: 'Breakout',
  GAMMA: 'Gamma',
};

export default function ScreenerModal({
  isOpen,
  onClose,
  onSelectAndAnalyze,
  onAnalyzeScreener,
}: ScreenerModalProps) {
  const [data, setData] = useState<ScreenerResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const { dialogRef, titleId, dialogProps } = useModalDialog({ isOpen, onClose });

  const fetchScreenerData = useCallback(async (force = false) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/screener${force ? '?force=true' : ''}`,
        force ? { signal: controller.signal, cache: 'no-store' } : { signal: controller.signal }
      );
      const json = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (res.ok && json?.ok && json?.data) {
        setData(json.data);
      } else {
        throw new Error(json?.message || 'Gagal memuat hasil screening.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      console.error(err);
      setError(err.message || 'Terjadi kesalahan saat memindai Kompas 100.');
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isOpen && !data) {
      fetchScreenerData(false);
    }
  }, [isOpen, data, fetchScreenerData]);

  useEffect(() => {
    return () => {
      fetchAbortRef.current?.abort();
    };
  }, []);

  const signals = data?.signals || [];
  const filteredSignals = signals.filter((item) => {
    if (filterType === 'ALL') return true;
    if (filterType === 'CONFLUENCE') return Boolean(item.confluence?.isConfluence);
    if (filterType === 'G_ACC') return item.signal === 'G ACC';
    if (filterType === 'BREAKOUT') return item.signal === 'BETA BREAKOUT';
    if (filterType === 'GAMMA') return item.signal === 'SMART GAMMA';
    return true;
  });

  const handleSendSummaryToGemini = () => {
    if (isLoading || filteredSignals.length === 0) return;
    const activeFilterLabel = FILTER_LABELS[filterType] || 'Semua';
    const result = buildScreenerSummaryPrompt(filteredSignals, activeFilterLabel);
    if (!result.prompt) return;

    onAnalyzeScreener(result.prompt, result.tickers, result.label);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...dialogProps}
      className="m-auto p-0 terminal-card text-terminal-200 rounded-2xl w-[calc(100%-1.5rem)] sm:w-[calc(100%-2.5rem)] max-w-5xl shadow-tactile-lg max-h-[92vh] overflow-hidden open:flex open:flex-col backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between p-4 border-b border-terminal-800 terminal-dot-grid bg-terminal-950/90">
        <div className="flex items-center gap-3">
          <IconTile icon={Compass} tone="mint" size="md" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 id={titleId} className="font-extrabold text-terminal-200 text-base tracking-tight">
                Screener MaX V7.30 — Radar Saham BEI
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-terminal-900 text-mint border border-mint/45 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-mint" aria-hidden="true" />
                LIVE RADAR
              </span>
            </div>
            <p className="text-xs text-terminal-400">
              Pemindai kuantitatif harian: G ACC (Akumulasi Bandar), Breakout, Smart Gamma, dan Deteksi Multi-Scanner Confluence.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchScreenerData(true)}
            disabled={isLoading}
            aria-label="Perbarui Data Screening (Force Scan)"
            title="Perbarui Data Screening (Force Scan)"
            className="tactile-focus p-1.5 rounded-lg border border-terminal-700 bg-terminal-900 text-terminal-400 hover:text-mint hover:border-mint/50 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? 'motion-safe:animate-spin text-mint' : ''}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Screener MaX"
            className="tactile-focus p-1.5 rounded-lg text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent hover:border-terminal-700 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Status & Cache Information Bar */}
      <div className="px-4 py-2 bg-terminal-950 border-b border-terminal-800 flex flex-wrap items-center justify-between text-xs text-terminal-400 gap-2">
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
          <span>
            Total Diperiksa: <strong className="text-terminal-200">{data?.totalScreened || 0} Saham</strong>
          </span>
          <span aria-hidden="true">•</span>
          <span>
            Sinyal Ditemukan: <strong className="text-mint">{data?.totalSignals || 0} Saham</strong>
          </span>
          {data && (
            <>
              <span aria-hidden="true">•</span>
              <span className="text-terminal-400">
                Scan: {data.scanDate} ({data.cachedAt})
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-mint bg-terminal-900 px-2 py-0.5 rounded border border-mint/35 font-mono">
          <CheckCircle className="w-3 h-3 text-mint" aria-hidden="true" />
          <span>Anti-Blocking Enabled (Gently Batched + Daily Cache)</span>
        </div>
      </div>

      {/* Filter Navigation Tabs */}
      <div className="p-3 border-b border-terminal-800 bg-terminal-900 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <button
            type="button"
            aria-pressed={filterType === 'ALL'}
            onClick={() => setFilterType('ALL')}
            className={`tactile-focus px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              filterType === 'ALL'
                ? 'bg-mint text-mint-ink border-ink font-bold shadow-tactile-xs'
                : 'text-terminal-400 border-terminal-800 hover:bg-terminal-850 hover:text-terminal-200'
            }`}
          >
            Semua ({signals.length})
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'CONFLUENCE'}
            onClick={() => setFilterType('CONFLUENCE')}
            className={`tactile-focus px-3 py-1.5 rounded-lg text-xs border transition-colors flex items-center gap-1.5 ${
              filterType === 'CONFLUENCE'
                ? 'bg-[#f6d95e] text-[#1f1502] border-ink font-bold shadow-tactile-xs'
                : 'text-amber-300 hover:bg-terminal-850 border-amber-700/50'
            }`}
          >
            <span>Confluence</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                filterType === 'CONFLUENCE'
                  ? 'bg-[#1f1502]/15 text-[#1f1502] font-bold'
                  : 'bg-terminal-950 text-amber-300 border border-amber-700/50'
              }`}
            >
              {signals.filter((s) => s.confluence?.isConfluence).length}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'G_ACC'}
            onClick={() => setFilterType('G_ACC')}
            className={`tactile-focus px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              filterType === 'G_ACC'
                ? 'bg-[#c5baf8] text-[#140e29] border-ink font-bold shadow-tactile-xs'
                : 'text-terminal-400 border-terminal-800 hover:bg-terminal-850 hover:text-terminal-200'
            }`}
          >
            G ACC ({signals.filter((s) => s.signal === 'G ACC').length})
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'BREAKOUT'}
            onClick={() => setFilterType('BREAKOUT')}
            className={`tactile-focus px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              filterType === 'BREAKOUT'
                ? 'bg-emerald-400 text-[#05140e] border-ink font-bold shadow-tactile-xs'
                : 'text-terminal-400 border-terminal-800 hover:bg-terminal-850 hover:text-terminal-200'
            }`}
          >
            Breakout ({signals.filter((s) => s.signal === 'BETA BREAKOUT').length})
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'GAMMA'}
            onClick={() => setFilterType('GAMMA')}
            className={`tactile-focus px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              filterType === 'GAMMA'
                ? 'bg-[#f6b4c0] text-[#28070e] border-ink font-bold shadow-tactile-xs'
                : 'text-terminal-400 border-terminal-800 hover:bg-terminal-850 hover:text-terminal-200'
            }`}
          >
            Gamma ({signals.filter((s) => s.signal === 'SMART GAMMA').length})
          </button>
        </div>

        {filteredSignals.length > 0 && (
          <button
            type="button"
            disabled={isLoading}
            onClick={handleSendSummaryToGemini}
            className="tactile-btn tactile-focus flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-mint hover:bg-mint-light text-mint-ink border-[1.5px] border-ink text-xs font-bold shadow-tactile-xs disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={2.3} aria-hidden="true" />
            <span>Analisa Lengkap via Gemini</span>
          </button>
        )}
      </div>

      {/* Modal Content / Table */}
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-10 h-10 border-4 border-cyan-500/20 border-t-cyan-500 rounded-full motion-safe:animate-spin" aria-hidden="true"></div>
            <p className="text-sm font-mono text-cyan-400">Sedang memindai Indeks Kompas 100 dengan aman...</p>
            <progress
              aria-label="Memindai Indeks Kompas 100"
              className="w-48 h-1.5 rounded-full overflow-hidden accent-cyan-400"
            />
            <p className="text-xs text-slate-500 font-mono">Batch throttle aktif untuk mencegah pembatasan rate limit.</p>
          </div>
        ) : error ? (
          <div className="text-center py-16 space-y-3">
            <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => fetchScreenerData(true)}
              className="px-4 py-2 rounded-lg bg-terminal-800 hover:bg-terminal-700 text-xs text-slate-200"
            >
              Coba Lagi
            </button>
          </div>
        ) : filteredSignals.length === 0 ? (
          <div className="text-center py-20 space-y-2 text-slate-400">
            <Filter className="w-8 h-8 text-slate-600 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-300">
              {filterType === 'CONFLUENCE'
                ? 'Tidak ada saham tumpang tindih (Confluence) antar-scanner hari ini.'
                : 'Tidak ada sinyal aktif pada kategori ini hari ini.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {filterType === 'CONFLUENCE'
                ? `Seluruh ${data?.signals?.length || 0} saham aktif terdistribusi pada setup utamanya masing-masing. Saham akan otomatis muncul di sini jika memicu multi-scanner bersamaan.`
                : 'Pasar mungkin sedang berkonsolidasi atau di bawah tekanan.'}
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Hasil screening saham MaX V7.30"
            className="overflow-x-auto rounded-xl border border-terminal-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
          >
            <table className="w-full text-xs font-mono text-left">
              <caption className="sr-only">
                Daftar sinyal saham hasil pemindaian Screener MaX V7.30 ({FILTER_LABELS[filterType] || 'Semua'})
              </caption>
              <thead className="bg-terminal-950 text-slate-400 border-b border-terminal-800 text-[11px]">
                <tr>
                  <th scope="col" className="py-2.5 px-3">Ticker / Emiten</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Harga (IDR)</th>
                  <th scope="col" className="py-2.5 px-3 text-center">Sinyal MaX</th>
                  <th scope="col" className="py-2.5 px-3 text-center">RVOL (Vol)</th>
                  <th scope="col" className="py-2.5 px-3 text-center">RSI (14)</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Buy 1 (Entry)</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Stop Loss</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Target 1</th>
                  <th scope="col" className="py-2.5 px-3 text-center">R/R</th>
                  <th scope="col" className="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-terminal-800/60 bg-terminal-900/40">
                {filteredSignals.map((item) => {
                  const isPos = item.change >= 0;
                  let badgeColor = 'bg-cyan-950 text-cyan-300 border-cyan-800';
                  if (item.signal === 'G ACC') badgeColor = 'bg-purple-950 text-purple-300 border-purple-700 shadow-sm shadow-purple-950';
                  else if (item.signal === 'BETA BREAKOUT') badgeColor = 'bg-emerald-950 text-emerald-300 border-emerald-800';
                  else if (item.signal === 'SMART GAMMA') badgeColor = 'bg-pink-950 text-pink-300 border-pink-800';
                  else if (item.signal === 'SMART SNIPER') badgeColor = 'bg-blue-950 text-blue-300 border-blue-800';
                  else if (item.signal === 'V-SHAPE') badgeColor = 'bg-indigo-950 text-indigo-300 border-indigo-800';
                  else if (item.signal === 'EARLY SWEEP') badgeColor = 'bg-amber-950 text-amber-300 border-amber-800';
                  else if (item.signal === 'PULLBACK') badgeColor = 'bg-amber-950 text-amber-300 border-amber-800';

                  const isConf = Boolean(item.confluence?.isConfluence);

                  return (
                    <tr
                      key={item.ticker}
                      className={`transition-colors ${
                        isConf
                          ? 'bg-amber-950/20 hover:bg-amber-900/30 border-l-2 border-amber-500/80'
                          : 'hover:bg-terminal-850/60'
                      }`}
                    >
                      <th scope="row" className="py-2.5 px-3 font-normal text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-100 text-sm">{item.ticker}</span>
                          {isConf && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 text-[9px] font-bold rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border border-amber-500/40 shadow-xs">
                              🔥 {item.confluence?.count}x
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 line-clamp-1">{item.name}</div>
                      </th>
                      <td className="py-2.5 px-3 text-right">
                        <div className="font-semibold text-slate-200">{formatDotNumber(item.price)}</div>
                        <div className={`text-[10px] flex items-center justify-end ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isPos ? (
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{isPos ? '+' : ''}{formatDotNumber(item.changePercent, 2)}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                            {item.signal}
                          </span>
                          {isConf && (
                            <span
                              className="text-[9px] font-mono font-medium text-amber-300 bg-amber-950/70 px-1.5 py-0.5 rounded border border-amber-700/60 whitespace-nowrap"
                              title={`Confluence Scanners: ${item.confluence?.scanners.join(' + ')}`}
                            >
                              {item.confluence?.scanners.join(' • ')}
                            </span>
                          )}
                          {!isConf && (
                            <div className="text-[9px] text-slate-500">{item.grade}</div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`font-semibold ${item.rvol >= 1.5 ? 'text-emerald-400 font-bold' : 'text-slate-300'}`}>
                          {formatDotNumber(item.rvol, 2)}x
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`${item.rsi14 <= 35 ? 'text-emerald-400' : item.rsi14 >= 70 ? 'text-rose-400' : 'text-slate-300'}`}>
                          {formatDotNumber(item.rsi14, 1)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {formatDotNumber(item.buyGrid.buy1)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="font-semibold text-rose-300">
                          {formatDotNumber(item.buyGrid.stopLoss)}
                        </div>
                        <div className="text-[10px] font-mono text-rose-400 font-medium">
                          ({item.buyGrid.slPercent !== undefined
                            ? formatDotNumber(item.buyGrid.slPercent, 1)
                            : `-${formatDotNumber(((item.buyGrid.buy1 - item.buyGrid.stopLoss) / item.buyGrid.buy1) * 100, 1)}`}%)
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="font-semibold text-emerald-300">
                          {formatDotNumber(item.buyGrid.target1)}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-400 font-medium">
                          (+{item.buyGrid.tp1Percent !== undefined
                            ? formatDotNumber(item.buyGrid.tp1Percent, 1)
                            : formatDotNumber(((item.buyGrid.target1 - item.buyGrid.buy1) / item.buyGrid.buy1) * 100, 1)}%)
                        </div>
                        {item.buyGrid.target2 && (
                          <div className="text-[9px] font-mono text-slate-400/80 mt-0.5">
                            TP2: {formatDotNumber(item.buyGrid.target2)} (+{formatDotNumber(item.buyGrid.tp2Percent || 0, 1)}%)
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="font-bold text-slate-100">{item.buyGrid.rewardRisk}</div>
                        {item.buyGrid.rewardRiskTp2 && (
                          <div className="text-[9px] font-mono text-cyan-400/90 mt-0.5 font-medium" title="R/R Target 2 (Full Swing)">
                            TP2 {item.buyGrid.rewardRiskTp2}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          disabled={isLoading}
                          aria-label={`Analisa ${item.ticker}`}
                          onClick={() => {
                            onSelectAndAnalyze(item.ticker);
                            onClose();
                          }}
                          className="tactile-btn tactile-focus px-2.5 py-1 rounded-md bg-mint hover:bg-mint-light text-mint-ink border border-ink text-[11px] font-bold shadow-tactile-xs disabled:opacity-50"
                        >
                          Analisa
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="p-3 bg-terminal-950/80 border-t border-terminal-800 flex items-center justify-between text-xs text-slate-400">
        <div className="text-[11px]">
          Disaring otomatis berdasarkan G ACC (Akumulasi Bandar), volume surge, momentum RSI, dan strategi grid MaX V7.30.
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg border border-terminal-700 hover:bg-terminal-800 text-slate-300 text-xs transition-colors"
        >
          Tutup
        </button>
      </div>
    </dialog>
  );
}
