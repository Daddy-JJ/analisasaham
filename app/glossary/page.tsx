'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowDown,
  BookOpen,
  ChevronDown,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import IconTile, { type IconTileTone } from '@/components/IconTile';
import TerminalRail from '@/components/TerminalRail';
import {
  ALL_GLOSSARY_ENTRIES,
  GLOSSARY_INDEX_KEYS,
  filterGlossaryEntries,
  groupGlossaryByIndex,
  type GlossaryCategory,
  type GlossaryEntry,
} from '@/lib/glossary-data';

const CATEGORY_TABS: Array<{ id: GlossaryCategory; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'BROKER', label: 'Broker IDX' },
  { id: 'WAVE', label: 'Elliott Wave' },
  { id: 'BANDAR', label: 'Bandarmology' },
  { id: 'SCREENER', label: 'Screener MaX' },
];

function getCategoryTone(category: GlossaryEntry['category']): IconTileTone {
  if (category === 'WAVE') return 'sky';
  if (category === 'BANDAR') return 'amber';
  if (category === 'SCREENER') return 'lavender';
  return 'mint';
}

export default function GlossaryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GlossaryCategory>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const catParam = new URLSearchParams(window.location.search).get('cat')?.toUpperCase();
    if (
      catParam === 'BROKER' ||
      catParam === 'WAVE' ||
      catParam === 'BANDAR' ||
      catParam === 'SCREENER'
    ) {
      setCategory(catParam);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const filteredEntries = useMemo(
    () => filterGlossaryEntries(ALL_GLOSSARY_ENTRIES, query, category),
    [query, category]
  );

  const { groups, activeKeys } = useMemo(
    () => groupGlossaryByIndex(filteredEntries),
    [filteredEntries]
  );

  const entryById = useMemo(
    () => new Map(ALL_GLOSSARY_ENTRIES.map((e) => [e.id, e])),
    []
  );

  const toggleUsage = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpToEntry = (targetId: string) => {
    const targetEntry = entryById.get(targetId);
    if (!targetEntry) return;

    // Ensure the target card is visible even if a narrow filter/search hid it
    if (!filteredEntries.some((e) => e.id === targetId)) {
      setQuery('');
      setCategory('ALL');
    }

    window.requestAnimationFrame(() => {
      const el = document.getElementById(`entry-${targetId}`);
      if (!el) return;
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
      setHighlightedId(targetId);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setHighlightedId((curr) => (curr === targetId ? null : curr));
      }, 1500);
    });
  };

  const jumpToLetter = (letter: string) => {
    const el = document.getElementById(`group-${letter}`);
    if (!el) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-terminal-950 text-terminal-200">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b-[1.5px] border-terminal-800 bg-terminal-950/90 backdrop-blur-md px-3 sm:px-4 py-2.5">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <IconTile icon={BookOpen} tone="mint" size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-terminal-200 tracking-tight text-sm sm:text-base truncate">
                  GEMINI IDX PRO
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-terminal-850 text-mint border border-mint/40 font-semibold shrink-0">
                  REFERENSI
                </span>
              </div>
              <p className="text-[11px] text-terminal-400 truncate hidden sm:block">
                Kamus Elliott Wave, Bandarmology &amp; Direktori Kode Broker BEI
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="tactile-btn tactile-focus shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-mint hover:bg-mint-light text-mint-ink border-[1.5px] border-ink shadow-tactile-xs text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2.4} aria-hidden="true" />
            <span className="sm:hidden">Terminal</span>
            <span className="hidden sm:inline">Kembali ke Terminal</span>
          </Link>
        </div>
      </header>

      {/* Main App Shell */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 pt-4 pb-24 lg:pb-12 flex items-start gap-4">
        <TerminalRail activeRoute="glossary" glossaryCount={ALL_GLOSSARY_ENTRIES.length} />

        <main className="flex-1 min-w-0 max-w-[1040px] mx-auto space-y-6">
          {/* Page Hero Copy */}
          <section aria-labelledby="glossary-title" className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-terminal-900 border border-terminal-700 text-[11px] font-mono text-mint font-semibold">
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>REFERENSI TERMINAL BEI</span>
            </div>
            <h1
              id="glossary-title"
              className="text-2xl sm:text-4xl font-extrabold tracking-tight text-terminal-200"
            >
              Kamus Istilah &amp;{' '}
              <span className="inline-block px-2 py-0.5 rounded-md bg-mint text-mint-ink border-[1.5px] border-ink shadow-tactile-xs">
                Kode Broker IDX
              </span>
            </h1>
            <p className="text-sm text-terminal-400 max-w-2xl leading-relaxed">
              {ALL_GLOSSARY_ENTRIES.length} entri terstruktur yang dipakai langsung di chart Elliott
              Wave, widget Bandarmology, Screener MaX, dan tabel Broker Summary.
            </p>
          </section>

          {/* Sticky Search + Category + A-Z Jump Rail (sticky on sm+ so mobile viewport keeps ample scroll space) */}
          <section
            aria-label="Pencarian dan navigasi abjad"
            className="sm:sticky sm:top-[64px] z-20 bg-terminal-950/95 backdrop-blur-md pt-2 pb-3 border-b border-terminal-800 space-y-2.5"
          >
            {/* Search Box */}
            <div className="relative flex items-center bg-terminal-900 border-[1.5px] border-terminal-600 rounded-xl shadow-tactile-md focus-within:border-mint focus-within:ring-2 focus-within:ring-mint/25">
              <Search
                className="w-4 h-4 text-mint ml-3.5 shrink-0"
                aria-hidden="true"
              />
              <label htmlFor="glossary-search-input" className="sr-only">
                Cari istilah teknikal atau kode broker BEI
              </label>
              <input
                id="glossary-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari di daftar (contoh: YP, AK, Invalidation, Confluence, G ACC)..."
                className="w-full bg-transparent px-3 py-3 text-sm font-medium text-terminal-200 placeholder-terminal-400/70 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="mr-2 p-1.5 rounded-lg text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                {CATEGORY_TABS.map((tab) => {
                  const active = category === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(tab.id)}
                      className={`tactile-focus px-3 py-1 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-mint text-mint-ink border-ink font-bold shadow-tactile-xs'
                          : 'bg-terminal-900 border-terminal-700 text-terminal-400 hover:text-terminal-200 hover:border-terminal-600'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-[11px] font-mono text-terminal-400 tabular-nums">
                {filteredEntries.length} hasil ditampilkan
              </span>
            </div>

            {/* 27-Key A-Z Jump Rail */}
            <div
              role="navigation"
              aria-label="Lompat ke huruf"
              className="grid grid-cols-9 sm:grid-cols-[repeat(14,minmax(0,1fr))] lg:grid-cols-[repeat(27,minmax(0,1fr))] gap-1"
            >
              {GLOSSARY_INDEX_KEYS.map((key) => {
                const hasItems = activeKeys.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!hasItems}
                    onClick={() => jumpToLetter(key)}
                    aria-label={`Lompat ke grup ${key}`}
                    className={`tactile-focus h-8 rounded-md text-xs font-mono font-bold border transition-colors ${
                      hasItems
                        ? 'bg-terminal-900 border-terminal-600 text-terminal-200 hover:border-mint hover:text-mint shadow-tactile-xs'
                        : 'bg-terminal-950 border-dashed border-terminal-800 text-terminal-600 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Featured Priority Card (when unfiltered) */}
          {query.trim() === '' && category === 'ALL' && (
            <section
              aria-label="Referensi prioritas terminal"
              className="terminal-dot-grid bg-terminal-900 border-[1.5px] border-mint/65 rounded-2xl p-5 shadow-tactile-mint flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-2 max-w-2xl">
                <span className="inline-block px-2 py-0.5 rounded bg-mint text-mint-ink border border-ink text-[11px] font-mono font-bold">
                  KONSEP KUNCI TERMINAL
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-terminal-200 tracking-tight">
                  Confluence &amp; Invalidation Level
                </h2>
                <p className="text-xs sm:text-sm text-terminal-400 leading-relaxed">
                  Kombinasi konfirmasi multi-indikator (Wave + Fibonacci + Bandarmology) disertai
                  batas invalidasi struktural untuk eksekusi Trading Plan yang terukur.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToEntry('confluence')}
                  className="tactile-btn tactile-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-mint hover:bg-mint-light text-mint-ink border-[1.5px] border-ink shadow-tactile-xs text-xs font-bold"
                >
                  <span>Lihat di Daftar</span>
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* Glossary Index Groups */}
          {groups.length === 0 ? (
            <div className="terminal-card rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-terminal-200">
                Tidak ada istilah atau kode broker yang cocok dengan &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('ALL');
                }}
                className="tactile-btn tactile-focus mt-2 px-3.5 py-1.5 rounded-lg bg-mint text-mint-ink border border-ink text-xs font-bold"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {groups.map((group) => (
                <section
                  key={group.letter}
                  id={`group-${group.letter}`}
                  className="grid grid-cols-1 sm:grid-cols-[56px_1fr] gap-3 sm:gap-4 scroll-mt-20 sm:scroll-mt-[230px]"
                >
                  {/* Sticky Crisp Index Tile (Zero Rotation) */}
                  <div>
                    <div className="sm:sticky sm:top-[224px] w-12 h-12 rounded-xl bg-mint text-mint-ink border-[1.5px] border-ink shadow-tactile-sm font-mono font-extrabold text-xl flex items-center justify-center">
                      {group.letter}
                    </div>
                  </div>

                  {/* Term / Broker Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {group.entries.map((entry) => {
                      const isExpanded = Boolean(expandedIds[entry.id]);
                      const isFlashed = highlightedId === entry.id;
                      const usagePanelId = `usage-${entry.id}`;

                      return (
                        <article
                          key={entry.id}
                          id={`entry-${entry.id}`}
                          className={`terminal-card rounded-xl p-4 flex flex-col justify-between gap-3 scroll-mt-20 sm:scroll-mt-[230px] transition-colors ${
                            isFlashed ? 'glossary-flash' : ''
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <IconTile
                                  icon={BookOpen}
                                  tone={getCategoryTone(entry.category)}
                                  size="xs"
                                />
                                {entry.code && (
                                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-terminal-950 text-mint border border-mint/35">
                                    {entry.code}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-mono text-terminal-400 uppercase tracking-wider shrink-0">
                                {entry.categoryLabel}
                              </span>
                            </div>

                            <h3 className="text-base font-extrabold text-terminal-200 tracking-tight leading-snug">
                              {entry.title}
                            </h3>

                            <p className="text-xs text-terminal-400 leading-relaxed">
                              {entry.summary}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-1">
                            {/* Expandable Usage Accordion */}
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={usagePanelId}
                              onClick={() => toggleUsage(entry.id)}
                              className="tactile-focus w-full flex items-center justify-between px-3 py-2 rounded-lg bg-terminal-950 border border-terminal-700 hover:border-mint/60 text-mint text-[11px] font-mono font-semibold transition-colors"
                            >
                              <span>Cara Baca di Terminal</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>

                            {isExpanded && (
                              <div
                                id={usagePanelId}
                                className="p-2.5 rounded-lg bg-terminal-950/90 border border-dashed border-terminal-700 text-xs text-terminal-200 leading-relaxed"
                              >
                                {entry.terminalUsage}
                              </div>
                            )}

                            {/* Related Cross-Link Chips */}
                            {entry.relatedIds.length > 0 && (
                              <div className="flex items-center flex-wrap gap-1.5 pt-1 border-t border-terminal-800/80">
                                <span className="text-[10px] font-mono text-terminal-400">
                                  Terkait:
                                </span>
                                {entry.relatedIds.map((relId) => {
                                  const rel = entryById.get(relId);
                                  if (!rel) return null;
                                  return (
                                    <button
                                      key={relId}
                                      type="button"
                                      onClick={() => jumpToEntry(relId)}
                                      className="tactile-focus px-2 py-0.5 rounded-md bg-terminal-850 hover:bg-terminal-800 border border-terminal-700 hover:border-mint/60 text-[11px] font-mono text-terminal-200 hover:text-mint transition-colors"
                                    >
                                      {rel.code || rel.title}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
