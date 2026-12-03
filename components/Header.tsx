'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  TrendingUp,
  Layers,
  Compass,
  ShieldAlert,
  Cpu,
  FileSpreadsheet,
  BookOpen,
} from 'lucide-react';
import { sanitizeTickerInput } from '@/lib/security';
import IconTile from './IconTile';

interface HeaderProps {
  currentTicker: string;
  onSelectTicker: (ticker: string) => void;
  onTriggerPhase: (phaseText: string) => void;
  onOpenBroksumModal: () => void;
  onOpenScreenerModal: () => void;
  hasBroksumData: boolean;
  isLoading: boolean;
}

const POPULAR_TICKERS = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'AMMN', 'BREN', 'IHSG'];

function HeaderComponent({
  currentTicker,
  onSelectTicker,
  onTriggerPhase,
  onOpenBroksumModal,
  onOpenScreenerModal,
  hasBroksumData,
  isLoading,
}: HeaderProps) {
  const [searchInput, setSearchInput] = useState(currentTicker);

  useEffect(() => {
    setSearchInput(currentTicker);
  }, [currentTicker]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const clean = sanitizeTickerInput(searchInput);
    if (clean) {
      setSearchInput(clean);
      onSelectTicker(clean);
    }
  };

  return (
    <header className="border-b-[1.5px] border-terminal-800 bg-terminal-950/90 backdrop-blur-md sticky top-0 z-30 px-3 sm:px-4 py-2.5">
      <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        {/* Brand & Live Terminal Badge */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <IconTile icon={TrendingUp} tone="mint" size="md" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-terminal-200 tracking-tight text-sm sm:text-base">
                  GEMINI IDX PRO
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-terminal-850 text-mint border border-mint/40 font-semibold">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-mint motion-safe:animate-pulse"
                    aria-hidden="true"
                  />
                  TERMINAL
                </span>
              </div>
              <p className="text-[11px] text-terminal-400">
                Elliott Wave, Fibonacci &amp; Bandarmology BEI
              </p>
            </div>
          </div>

          <Link
            href="/glossary"
            className="md:hidden tactile-focus inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-terminal-700 bg-terminal-900 text-xs font-mono text-terminal-200 hover:border-mint/60 hover:text-mint transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-mint" aria-hidden="true" />
            <span>Kamus</span>
          </Link>
        </div>

        {/* Command Ticker Search + Broksum */}
        <div className="flex items-center gap-2 flex-1 max-w-lg">
          <form onSubmit={handleSubmit} className="relative w-full">
            <label htmlFor="ticker-search-input" className="sr-only">
              Cari Ticker Saham BEI
            </label>
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-terminal-400"
              aria-hidden="true"
            />
            <input
              id="ticker-search-input"
              type="text"
              maxLength={12}
              value={searchInput}
              onChange={(e) => setSearchInput(sanitizeTickerInput(e.target.value))}
              placeholder="Ketik Ticker BEI (BBCA, TLKM, IHSG)..."
              aria-label="Cari Ticker Saham BEI"
              className="w-full pl-9 pr-24 py-1.5 text-sm bg-terminal-900 border-[1.5px] border-terminal-700 rounded-lg text-terminal-200 placeholder-terminal-400/70 shadow-tactile-xs focus:outline-none focus:border-mint focus:ring-2 focus:ring-mint/25 transition-colors uppercase font-mono"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-terminal-400 bg-terminal-950 border border-terminal-700 rounded">
                ⌘K
              </kbd>
              <button
                type="submit"
                disabled={isLoading || !searchInput.trim()}
                className="tactile-btn px-2.5 py-1 text-xs font-bold rounded-md bg-mint hover:bg-mint-light text-mint-ink border border-ink disabled:opacity-50"
              >
                Cari
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={onOpenBroksumModal}
            className={`tactile-btn tactile-focus relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-semibold shadow-tactile-xs ${
              hasBroksumData
                ? 'bg-[#211a06] border-bandar/70 text-amber-300'
                : 'bg-terminal-900 border-terminal-700 hover:border-terminal-600 text-terminal-200'
            }`}
            title="Tempel Data Broker Summary (Broksum)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-bandar-light" aria-hidden="true" />
            <span className="hidden sm:inline">Broksum</span>
            {hasBroksumData && (
              <span
                className="w-2 h-2 rounded-full bg-mint motion-safe:animate-pulse"
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {/* Popular Quick Tickers */}
        <div className="hidden xl:flex items-center gap-1">
          <span className="text-[10px] text-terminal-400 font-mono uppercase tracking-wider mr-1">
            Hot:
          </span>
          {POPULAR_TICKERS.map((t) => {
            const active = currentTicker === t;
            return (
              <button
                key={t}
                type="button"
                disabled={isLoading}
                aria-pressed={active}
                onClick={() => {
                  setSearchInput(t);
                  onSelectTicker(t);
                }}
                className={`tactile-focus px-2 py-1 text-xs font-mono rounded-md border transition-colors disabled:opacity-50 ${
                  active
                    ? 'bg-mint text-mint-ink border-ink font-bold shadow-tactile-xs'
                    : 'bg-terminal-900 hover:bg-terminal-850 text-terminal-400 hover:text-terminal-200 border-terminal-800'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-Phase Tactical Action Pills */}
      <div className="max-w-[1600px] mx-auto mt-2 pt-2 border-t border-terminal-800/80 flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
        <span className="text-[11px] text-terminal-400 font-mono flex items-center gap-1 shrink-0">
          <Compass className="w-3 h-3 text-mint" aria-hidden="true" /> Jalur Analisa:
        </span>

        <button
          type="button"
          onClick={() =>
            onTriggerPhase(
              `${currentTicker} fase 1: wave count & invalidation rules (fokus ringkas & to the point)`
            )
          }
          disabled={isLoading}
          className="tactile-btn tactile-focus flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-terminal-900 border border-mint/40 hover:border-mint text-mint-light whitespace-nowrap disabled:opacity-50"
        >
          <Layers className="w-3 h-3 text-mint" aria-hidden="true" />
          <span>Fase 1: Elliott Wave</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTriggerPhase(
              `${currentTicker} fase 2: fibonacci targets & confluence S/R (fokus ringkas & to the point)`
            )
          }
          disabled={isLoading}
          className="tactile-btn tactile-focus flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-terminal-900 border border-wave/40 hover:border-wave text-wave-light whitespace-nowrap disabled:opacity-50"
        >
          <TrendingUp className="w-3 h-3 text-wave" aria-hidden="true" />
          <span>Fase 2: Fibonacci Targets</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTriggerPhase(
              `${currentTicker} fase 3: bandarmology & volume VPA confirmation (fokus ringkas & to the point)`
            )
          }
          disabled={isLoading}
          className="tactile-btn tactile-focus flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-terminal-900 border border-bandar/40 hover:border-bandar text-amber-300 whitespace-nowrap disabled:opacity-50"
        >
          <Cpu className="w-3 h-3 text-bandar" aria-hidden="true" />
          <span>Fase 3: Bandarmology &amp; Volume</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTriggerPhase(
              `${currentTicker} fase 4: langsung buat actionable trading plan tabel entry zone, stop loss, tp1, tp2, r/r (fokus to the point, jangan ulang fase 1-3)`
            )
          }
          disabled={isLoading}
          className="tactile-btn tactile-focus flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-terminal-900 border border-purple-500/40 hover:border-purple-400 text-purple-300 whitespace-nowrap disabled:opacity-50"
        >
          <ShieldAlert className="w-3 h-3 text-purple-400" aria-hidden="true" />
          <span>Fase 4: Complete Trading Plan</span>
        </button>

        <button
          type="button"
          onClick={onOpenScreenerModal}
          disabled={isLoading}
          className="tactile-btn tactile-focus ml-auto flex items-center gap-1.5 px-3 py-1 text-xs rounded-lg bg-terminal-850 border-[1.5px] border-terminal-600 hover:border-mint text-terminal-200 font-semibold whitespace-nowrap disabled:opacity-50 shadow-tactile-xs"
        >
          <Compass className="w-3.5 h-3.5 text-mint" aria-hidden="true" />
          <span>Screener MaX (Kompas 100)</span>
        </button>

        <Link
          href="/glossary"
          className="hidden md:inline-flex tactile-btn tactile-focus items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-terminal-900 border border-terminal-700 hover:border-mint/60 text-terminal-200 hover:text-mint font-medium whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5 text-mint" aria-hidden="true" />
          <span>Kamus &amp; Broker IDX</span>
        </Link>
      </div>
    </header>
  );
}

export default React.memo(HeaderComponent);
