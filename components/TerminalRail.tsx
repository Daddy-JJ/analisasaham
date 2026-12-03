'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Columns,
  Compass,
  LineChart,
  MessageSquare,
  Radar,
  FileSpreadsheet,
  BookOpen,
  PanelLeftOpen,
  PanelLeftClose,
} from 'lucide-react';
import IconTile, { type IconTileTone } from './IconTile';
import type { TerminalViewMode } from './TerminalWorkspace';

interface TerminalRailProps {
  activeRoute: 'terminal' | 'glossary';
  viewMode?: TerminalViewMode;
  onChangeViewMode?: (mode: TerminalViewMode) => void;
  onOpenScreenerModal?: () => void;
  onOpenBroksumModal?: () => void;
  hasBroksumData?: boolean;
  glossaryCount?: number;
}

const VIEW_ITEMS: Array<{
  id: TerminalViewMode;
  label: string;
  shortLabel: string;
  icon: typeof Columns;
  tone: IconTileTone;
}> = [
  { id: 'split', label: 'Split Terminal', shortLabel: 'Split', icon: Columns, tone: 'mint' },
  { id: 'wave', label: 'Elliott Wave', shortLabel: 'Wave', icon: Compass, tone: 'sky' },
  { id: 'chart', label: 'TradingView', shortLabel: 'Chart', icon: LineChart, tone: 'amber' },
  { id: 'chat', label: 'AI Copilot', shortLabel: 'AI Pro', icon: MessageSquare, tone: 'lavender' },
];

export default function TerminalRail({
  activeRoute,
  viewMode = 'split',
  onChangeViewMode,
  onOpenScreenerModal,
  onOpenBroksumModal,
  hasBroksumData = false,
  glossaryCount = 62,
}: TerminalRailProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const renderViewButton = (item: (typeof VIEW_ITEMS)[number]) => {
    const isActive = activeRoute === 'terminal' && viewMode === item.id;
    const baseClasses = `tactile-btn tactile-focus w-full flex items-center gap-2.5 px-2 py-2 rounded-xl border text-left transition-colors ${
      isActive
        ? 'bg-terminal-850 border-mint/70 text-mint shadow-tactile-xs'
        : 'bg-transparent border-transparent hover:bg-terminal-850/70 hover:border-terminal-700 text-terminal-200'
    }`;

    const content = (
      <>
        <IconTile icon={item.icon} tone={isActive ? 'mint' : item.tone} size="sm" />
        {isExpanded && (
          <span className="text-xs font-semibold truncate">{item.label}</span>
        )}
      </>
    );

    if (activeRoute === 'terminal' && onChangeViewMode) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => onChangeViewMode(item.id)}
          aria-pressed={isActive}
          title={item.label}
          className={baseClasses}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.id === 'split' ? '/' : `/?view=${item.id}`}
        title={item.label}
        className={baseClasses}
      >
        {content}
      </Link>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Left Rail */}
      <aside
        aria-label="Navigasi Terminal"
        className={`hidden lg:flex flex-col justify-between shrink-0 sticky top-[116px] h-[calc(100dvh-132px)] bg-terminal-900 border-[1.5px] border-terminal-700 rounded-2xl p-2.5 shadow-tactile-md transition-[width] duration-200 ${
          isExpanded ? 'w-[216px]' : 'w-[68px]'
        }`}
      >
        <div className="space-y-4">
          {/* Expand / Collapse Control */}
          <div className={`flex items-center ${isExpanded ? 'justify-between px-1' : 'justify-center'}`}>
            {isExpanded && (
              <span className="text-[10px] font-mono uppercase tracking-wider text-terminal-400 font-semibold">
                Tampilan
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Ciutkan panel navigasi' : 'Perluas panel navigasi'}
              title={isExpanded ? 'Ciutkan Rail' : 'Perluas Rail'}
              className="tactile-focus min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-terminal-700 bg-terminal-950 text-terminal-400 hover:text-mint hover:border-mint/50 transition-colors"
            >
              {isExpanded ? (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Workspace Modes */}
          <nav aria-label="Mode Terminal" className="space-y-1.5">
            {VIEW_ITEMS.map(renderViewButton)}
          </nav>

          <div className="border-t border-terminal-800 pt-3 space-y-1.5">
            {isExpanded && (
              <span className="block px-1 text-[10px] font-mono uppercase tracking-wider text-terminal-400 font-semibold">
                Alat & Referensi
              </span>
            )}

            {onOpenScreenerModal && (
              <button
                type="button"
                onClick={onOpenScreenerModal}
                title="Screener MaX V7.30"
                className="tactile-btn tactile-focus w-full flex items-center gap-2.5 px-2 py-2 rounded-xl border border-transparent hover:bg-terminal-850/70 hover:border-terminal-700 text-terminal-200 text-left"
              >
                <IconTile icon={Radar} tone="lavender" size="sm" />
                {isExpanded && (
                  <span className="text-xs font-semibold truncate">Screener MaX</span>
                )}
              </button>
            )}

            {onOpenBroksumModal && (
              <button
                type="button"
                onClick={onOpenBroksumModal}
                title="Broker Summary & OCR"
                className="tactile-btn tactile-focus relative w-full flex items-center gap-2.5 px-2 py-2 rounded-xl border border-transparent hover:bg-terminal-850/70 hover:border-terminal-700 text-terminal-200 text-left"
              >
                <IconTile icon={FileSpreadsheet} tone="amber" size="sm" />
                {isExpanded && (
                  <span className="text-xs font-semibold truncate">Broker Summary</span>
                )}
                {hasBroksumData && (
                  <span
                    className="w-2 h-2 rounded-full bg-mint shrink-0 ml-auto"
                    aria-label="Data Broksum aktif"
                  />
                )}
              </button>
            )}

            <Link
              href="/glossary"
              aria-current={activeRoute === 'glossary' ? 'page' : undefined}
              title="Kamus Wave, Bandarmology & Kode Broker IDX"
              className={`tactile-btn tactile-focus w-full flex items-center gap-2.5 px-2 py-2 rounded-xl border text-left ${
                activeRoute === 'glossary'
                  ? 'bg-terminal-850 border-mint/70 text-mint shadow-tactile-xs'
                  : 'border-transparent hover:bg-terminal-850/70 hover:border-terminal-700 text-terminal-200'
              }`}
            >
              <IconTile
                icon={BookOpen}
                tone={activeRoute === 'glossary' ? 'mint' : 'sky'}
                size="sm"
              />
              {isExpanded && (
                <div className="flex items-center justify-between flex-1 min-w-0 gap-1">
                  <span className="text-xs font-semibold truncate">Kamus & Broker</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-terminal-950 border border-terminal-700 text-terminal-400">
                    {glossaryCount}
                  </span>
                </div>
              )}
            </Link>
          </div>
        </div>

        {/* Bottom Status Indicator */}
        <div
          className={`pt-3 border-t border-terminal-800 flex items-center ${
            isExpanded ? 'gap-2 px-1.5' : 'justify-center'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full bg-mint motion-safe:animate-pulse shrink-0"
            aria-hidden="true"
          />
          {isExpanded && (
            <span className="text-[10px] font-mono text-terminal-400 truncate">
              IDX EOD • GEMINI PRO
            </span>
          )}
        </div>
      </aside>

      {/* Mobile / Tablet Floating Bottom Pill Dock */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="lg:hidden fixed bottom-3 inset-x-3 z-30 bg-terminal-900/95 backdrop-blur-md border-[1.5px] border-terminal-700 rounded-2xl px-2 py-1.5 shadow-tactile-md"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          {activeRoute === 'terminal' && onChangeViewMode ? (
            <>
              <button
                type="button"
                onClick={() => onChangeViewMode('split')}
                aria-pressed={viewMode === 'split'}
                className={`tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono transition-colors ${
                  viewMode === 'split'
                    ? 'bg-terminal-850 text-mint border border-mint/50 font-bold'
                    : 'text-terminal-400 hover:text-terminal-200'
                }`}
              >
                <Columns className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Split</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeViewMode('wave')}
                aria-pressed={viewMode === 'wave'}
                className={`tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono transition-colors ${
                  viewMode === 'wave'
                    ? 'bg-terminal-850 text-mint border border-mint/50 font-bold'
                    : 'text-terminal-400 hover:text-terminal-200'
                }`}
              >
                <Compass className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Wave</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeViewMode('chat')}
                aria-pressed={viewMode === 'chat'}
                className="tactile-btn tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-mint text-mint-ink border-[1.5px] border-ink shadow-tactile-xs text-[10px] font-mono font-bold"
              >
                <MessageSquare className="w-4 h-4 mb-0.5" strokeWidth={2.4} aria-hidden="true" />
                <span>AI Pro</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenScreenerModal?.()}
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono text-terminal-400 hover:text-terminal-200"
              >
                <Radar className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Screener</span>
              </button>

              <Link
                href="/glossary"
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono text-terminal-400 hover:text-mint"
              >
                <BookOpen className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Kamus</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/"
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono text-terminal-400 hover:text-terminal-200"
              >
                <Columns className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Terminal</span>
              </Link>
              <Link
                href="/?view=wave"
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono text-terminal-400 hover:text-terminal-200"
              >
                <Compass className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Wave</span>
              </Link>
              <Link
                href="/?view=chat"
                className="tactile-btn tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-mint text-mint-ink border-[1.5px] border-ink shadow-tactile-xs text-[10px] font-mono font-bold"
              >
                <MessageSquare className="w-4 h-4 mb-0.5" strokeWidth={2.4} aria-hidden="true" />
                <span>AI Pro</span>
              </Link>
              <Link
                href="/?view=chart"
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono text-terminal-400 hover:text-terminal-200"
              >
                <LineChart className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Chart</span>
              </Link>
              <Link
                href="/glossary"
                aria-current="page"
                className="tactile-focus min-h-[44px] flex flex-col items-center justify-center rounded-xl text-[10px] font-mono bg-terminal-850 text-mint border border-mint/50 font-bold"
              >
                <BookOpen className="w-4 h-4 mb-0.5" aria-hidden="true" />
                <span>Kamus</span>
              </Link>
            </>
          )}
        </div>
      </nav>
    </>
  );
}
