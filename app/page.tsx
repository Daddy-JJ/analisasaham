'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Header from '@/components/Header';
import BroksumModal from '@/components/BroksumModal';
import ScreenerModal from '@/components/ScreenerModal';
import TerminalRail from '@/components/TerminalRail';
import TerminalWorkspace, { type TerminalViewMode } from '@/components/TerminalWorkspace';
import type { ChartUiState } from '@/components/ElliottWaveChart';
import { StockQuoteData } from '@/lib/yahoo-finance';
import { sanitizeTickerInput } from '@/lib/security';
import { ALL_GLOSSARY_ENTRIES } from '@/lib/glossary-data';
import { streamChatAnalysis } from '@/lib/chat-stream';
import {
  type ChatMode,
  type ChatSessionContext,
  type ChatMessage,
  formatChatContextLabel,
  normalizeComparableTicker,
  shouldShowBandarmologyForTicker,
  applySseEventToMessages,
  cleanupAbortedAssistantMessage,
} from '@/lib/chat-context';
import { MessageSquare, LineChart, Columns, Compass } from 'lucide-react';

interface SendMessageOptions {
  mode?: ChatMode;
  ticker?: string;
  screenerTickers?: string[];
  screenerLabel?: string;
  broksumOverride?: string;
  resetContext?: boolean;
  abortExisting?: boolean;
  scrollToChat?: boolean;
}

function areContextsEqual(a: ChatSessionContext, b: ChatSessionContext): boolean {
  if (a.mode !== b.mode) return false;
  if (a.mode === 'ticker' && b.mode === 'ticker') {
    return normalizeComparableTicker(a.ticker) === normalizeComparableTicker(b.ticker);
  }
  if (a.mode === 'screener' && b.mode === 'screener') {
    return (
      a.label === b.label &&
      a.tickers.length === b.tickers.length &&
      a.tickers.every((t, i) => t === b.tickers[i])
    );
  }
  if (a.mode === 'general' && b.mode === 'general') {
    return a.label === b.label;
  }
  return false;
}

const VIEW_TABS: Array<{ id: TerminalViewMode; label: string; activeClass: string; inactiveClass: string }> = [
  {
    id: 'split',
    label: 'Split View (Chart + Chat)',
    activeClass: 'bg-mint text-mint-ink border border-ink shadow-tactile-xs font-bold',
    inactiveClass: 'text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent',
  },
  {
    id: 'wave',
    label: 'Proyeksi Elliott Wave',
    activeClass: 'bg-[#9ee0f6] text-[#051a24] border border-ink shadow-tactile-xs font-bold',
    inactiveClass: 'text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent',
  },
  {
    id: 'chart',
    label: 'TradingView Live',
    activeClass: 'bg-[#f6d95e] text-[#1f1502] border border-ink shadow-tactile-xs font-bold',
    inactiveClass: 'text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent',
  },
  {
    id: 'chat',
    label: 'Analisa AI Pro',
    activeClass: 'bg-mint text-mint-ink border border-ink shadow-tactile-xs font-bold',
    inactiveClass: 'text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent',
  },
];

export default function Home() {
  const [currentTicker, setCurrentTicker] = useState('BBCA');
  const [chatContext, setChatContext] = useState<ChatSessionContext>({ mode: 'ticker', ticker: 'BBCA' });
  const [stockData, setStockData] = useState<StockQuoteData | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [activeAssistantMessageId, setActiveAssistantMessageId] = useState<string | null>(null);
  const [broksumByTicker, setBroksumByTicker] = useState<Record<string, string>>({});
  const [isBroksumModalOpen, setIsBroksumModalOpen] = useState(false);
  const [isScreenerModalOpen, setIsScreenerModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<TerminalViewMode>('split');
  const [chatDraft, setChatDraft] = useState('');
  const [chartUiState, setChartUiState] = useState<ChartUiState>({
    showProjection: true,
    showFibLevels: false,
    showRulesInfo: false,
  });
  const [chatFocusScrollSeq, setChatFocusScrollSeq] = useState(0);
  const [politeStatus, setPoliteStatus] = useState('');
  const [errorAlert, setErrorAlert] = useState('');

  const currentTickerRef = useRef(currentTicker);
  const chatContextRef = useRef(chatContext);
  const messagesRef = useRef(messages);
  const isLoadingChatRef = useRef(isLoadingChat);
  const broksumByTickerRef = useRef(broksumByTicker);
  const activeAssistantIdRef = useRef<string | null>(activeAssistantMessageId);
  const chatAbortRef = useRef<AbortController | null>(null);
  const marketAbortRef = useRef<AbortController | null>(null);
  const chatRequestIdRef = useRef(0);
  const messageSeqRef = useRef(0);
  const chatRegionRef = useRef<HTMLDivElement>(null);
  const shouldFocusChatRef = useRef(false);
  const pendingScrollToChatRef = useRef(false);

  currentTickerRef.current = currentTicker;
  chatContextRef.current = chatContext;
  messagesRef.current = messages;
  isLoadingChatRef.current = isLoadingChat;
  broksumByTickerRef.current = broksumByTicker;
  activeAssistantIdRef.current = activeAssistantMessageId;

  const currentBroksumKey = normalizeComparableTicker(currentTicker) || 'BBCA';
  const currentBroksumText = broksumByTicker[currentBroksumKey] ?? '';
  const showBandarmology = shouldShowBandarmologyForTicker(currentTicker);

  // Fetch real-time market data whenever ticker changes, aborting stale requests
  const loadMarketData = useCallback(
    async (ticker: string, signal?: AbortSignal, forceRefresh = false) => {
      if (!forceRefresh) {
        setStockData(null);
      } else {
        setErrorAlert('');
      }
      setIsLoadingData(true);
      try {
        const endpoint = forceRefresh
          ? `/api/market-data?ticker=${encodeURIComponent(ticker)}&refresh=true`
          : `/api/market-data?ticker=${encodeURIComponent(ticker)}`;
        const res = await fetch(
          endpoint,
          forceRefresh ? { signal, cache: 'no-store' } : { signal }
        );
        const json = await res.json().catch(() => null);
        if (signal?.aborted) return;
        if (res.ok && json?.ok && json?.data) {
          setStockData(json.data);
          if (forceRefresh) {
            setPoliteStatus(`Data harga ${ticker} diperbarui.`);
          }
        } else {
          const message = json?.message || `Gagal memperbarui data ${ticker}.`;
          if (forceRefresh) {
            setErrorAlert(message);
          } else {
            console.warn('Failed to load market data:', message);
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
        if (forceRefresh) {
          setErrorAlert(`Gagal memperbarui data ${ticker}. Silakan coba lagi.`);
        } else {
          console.error('Error fetching market data:', err);
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoadingData(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    marketAbortRef.current?.abort();
    const controller = new AbortController();
    marketAbortRef.current = controller;
    loadMarketData(currentTicker, controller.signal, false);
    return () => {
      controller.abort();
      if (marketAbortRef.current && marketAbortRef.current !== controller) {
        marketAbortRef.current.abort();
      }
      marketAbortRef.current = null;
    };
  }, [currentTicker, loadMarketData]);

  const handleRefreshMarketData = useCallback(() => {
    marketAbortRef.current?.abort();
    const controller = new AbortController();
    marketAbortRef.current = controller;
    void loadMarketData(currentTickerRef.current, controller.signal, true);
  }, [loadMarketData]);

  // Shift focus & smooth-scroll to chat after modals close and tabpanel mounts
  useEffect(() => {
    if (isScreenerModalOpen || isBroksumModalOpen) return;
    if (!shouldFocusChatRef.current && !pendingScrollToChatRef.current) return;
    if (viewMode !== 'split' && viewMode !== 'chat') return;

    const rafId = window.requestAnimationFrame(() => {
      const shouldFocus = shouldFocusChatRef.current;
      const shouldScroll = pendingScrollToChatRef.current;
      shouldFocusChatRef.current = false;
      pendingScrollToChatRef.current = false;

      const region = chatRegionRef.current;
      if (!region) return;
      if (shouldScroll && typeof region.scrollIntoView === 'function') {
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        region.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
      if (shouldFocus) {
        region.focus({ preventScroll: shouldScroll });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [isScreenerModalOpen, isBroksumModalOpen, viewMode, chatFocusScrollSeq]);

  // Clean up any active chat stream on unmount
  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

  // Sync optional initial ?view= query parameter (e.g. navigating back from /glossary)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const paramView = new URLSearchParams(window.location.search).get('view');
    if (paramView === 'split' || paramView === 'wave' || paramView === 'chart' || paramView === 'chat') {
      setViewMode(paramView);
    }
  }, []);

  // Command search keyboard shortcut (Cmd/Ctrl+K or / outside inputs/dialogs)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isBroksumModalOpen || isScreenerModalOpen) return;
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      const isSlash = !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '/';

      if (!isCmdK && !isSlash) return;
      e.preventDefault();
      const input = document.getElementById('ticker-search-input') as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.select();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isBroksumModalOpen, isScreenerModalOpen]);

  const abortActiveChat = useCallback((announce = false) => {
    chatRequestIdRef.current += 1;
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    const pendingAssistantId = activeAssistantIdRef.current;
    if (pendingAssistantId) {
      setMessages((prev) => cleanupAbortedAssistantMessage(prev, pendingAssistantId));
      activeAssistantIdRef.current = null;
      setActiveAssistantMessageId(null);
    }
    isLoadingChatRef.current = false;
    setIsLoadingChat(false);
    if (announce) {
      setPoliteStatus('Analisa Gemini dihentikan.');
    }
  }, []);

  const handleSelectTicker = useCallback(
    (newTicker: string) => {
      const sanitized = sanitizeTickerInput(newTicker);
      if (!sanitized) return;
      const clean = normalizeComparableTicker(sanitized) === 'IHSG' ? 'IHSG' : sanitized;
      if (clean === currentTickerRef.current && chatContextRef.current.mode === 'ticker') {
        return;
      }

      abortActiveChat();
      setCurrentTicker(clean);
      currentTickerRef.current = clean;

      const nextContext: ChatSessionContext = { mode: 'ticker', ticker: clean };
      setChatContext(nextContext);
      chatContextRef.current = nextContext;

      setMessages([]);
      messagesRef.current = [];
      setErrorAlert('');
      setPoliteStatus(`Analisa aktif beralih ke ${clean}`);
    },
    [abortActiveChat]
  );

  const handleSaveBroksum = useCallback((text: string) => {
    const key = normalizeComparableTicker(currentTickerRef.current) || 'BBCA';
    setBroksumByTicker((prev) => ({
      ...prev,
      [key]: text,
    }));
  }, []);

  const handleSendMessage = useCallback(
    async (text: string, options?: SendMessageOptions) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (isLoadingChatRef.current) {
        if (options?.abortExisting) {
          abortActiveChat();
        } else {
          return;
        }
      }

      // Switch view mode to split if user is on chart-only or wave-only mode so they see the AI response
      setViewMode((prev) => (prev === 'chart' || prev === 'wave' ? 'split' : prev));
      if (options?.scrollToChat) {
        pendingScrollToChatRef.current = true;
      }
      if (options?.scrollToChat || shouldFocusChatRef.current) {
        setChatFocusScrollSeq((seq) => seq + 1);
      }

      const effectiveMode: ChatMode = options?.mode ?? chatContextRef.current.mode;
      let effectiveContext: ChatSessionContext;
      let effectiveTicker: string | null = null;

      if (effectiveMode === 'screener') {
        const tickers =
          options?.screenerTickers ??
          (chatContextRef.current.mode === 'screener' ? chatContextRef.current.tickers : []);
        const label =
          options?.screenerLabel ??
          (chatContextRef.current.mode === 'screener'
            ? chatContextRef.current.label
            : 'Screener MaX V7.30');
        effectiveContext = { mode: 'screener', label, tickers };
      } else if (effectiveMode === 'general') {
        const label =
          options?.screenerLabel ??
          (chatContextRef.current.mode === 'general' ? chatContextRef.current.label : 'Umum');
        effectiveContext = { mode: 'general', label };
      } else {
        const targetTicker = sanitizeTickerInput(
          options?.ticker ??
            (chatContextRef.current.mode === 'ticker'
              ? chatContextRef.current.ticker
              : currentTickerRef.current)
        );
        effectiveTicker = targetTicker;
        effectiveContext = { mode: 'ticker', ticker: targetTicker };

        if (targetTicker && targetTicker !== currentTickerRef.current) {
          setCurrentTicker(targetTicker);
          currentTickerRef.current = targetTicker;
        }
      }

      const prevContext = chatContextRef.current;
      const didContextChange = Boolean(options?.resetContext) || !areContextsEqual(prevContext, effectiveContext);

      setChatContext(effectiveContext);
      chatContextRef.current = effectiveContext;

      const baseMessages = didContextChange ? [] : messagesRef.current;
      const effectiveHistory =
        effectiveMode === 'ticker'
          ? baseMessages
              .filter((m) => typeof m.content === 'string' && m.content.trim().length > 0)
              .slice(-10)
              .map((m) => ({ role: m.role, content: m.content.trim() }))
          : [];

      const broksumKey = normalizeComparableTicker(effectiveTicker) || 'BBCA';
      const effectiveBroksum =
        effectiveMode === 'ticker'
          ? options?.broksumOverride !== undefined
            ? options.broksumOverride
            : broksumByTickerRef.current[broksumKey] ?? ''
          : '';

      messageSeqRef.current += 1;
      const seq = messageSeqRef.current;
      const userMessageId = `user-${Date.now()}-${seq}`;
      const assistantMessageId = `assistant-${Date.now()}-${seq}`;

      const nextMessages: ChatMessage[] = [
        ...baseMessages,
        { id: userMessageId, role: 'user', content: trimmed },
      ];
      messagesRef.current = nextMessages;
      setMessages(nextMessages);

      activeAssistantIdRef.current = assistantMessageId;
      setActiveAssistantMessageId(assistantMessageId);
      isLoadingChatRef.current = true;
      setIsLoadingChat(true);
      setErrorAlert('');
      setPoliteStatus(`Memulai analisa ${formatChatContextLabel(effectiveContext)}`);

      const userController = new AbortController();
      chatAbortRef.current = userController;
      const requestId = ++chatRequestIdRef.current;

      const hasTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';
      const hasAny = typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function';
      const signal =
        hasTimeout && hasAny
          ? AbortSignal.any([userController.signal, AbortSignal.timeout(90_000)])
          : userController.signal;

      let completedNormally = false;

      try {
        await streamChatAnalysis({
          prompt: trimmed,
          mode: effectiveMode,
          ticker: effectiveMode === 'ticker' ? effectiveTicker : null,
          screenerTickers: effectiveContext.mode === 'screener' ? effectiveContext.tickers : undefined,
          broksumText: effectiveBroksum,
          history: effectiveHistory,
          context: effectiveContext,
          signal,
          isCurrentRequest: () => chatRequestIdRef.current === requestId,
          onMetaStockData: (incoming) => setStockData((prev) => ({ ...(prev || {}), ...incoming })),
          onTextChunk: (chunk) =>
            setMessages((prev) =>
              applySseEventToMessages(prev, assistantMessageId, {
                type: 'text',
                content: chunk,
              })
            ),
          onErrorEvent: (errMsg) => {
            setErrorAlert(errMsg);
            setMessages((prev) =>
              applySseEventToMessages(prev, assistantMessageId, {
                type: 'error',
                message: errMsg,
              })
            );
          },
        });

        completedNormally = chatRequestIdRef.current === requestId;
      } catch (err: any) {
        if (chatRequestIdRef.current !== requestId) return;

        if (err?.name === 'AbortError') {
          setMessages((prev) => cleanupAbortedAssistantMessage(prev, assistantMessageId));
          return;
        }

        const errMessage =
          err?.name === 'TimeoutError'
            ? 'Permintaan ke Gemini melebihi batas waktu (90 detik). Silakan coba lagi.'
            : err?.message || 'Gagal terhubung ke layanan analisa AI. Periksa koneksi dan coba lagi.';
        console.error('Chat error:', err);
        setErrorAlert(errMessage);
        setMessages((prev) =>
          applySseEventToMessages(prev, assistantMessageId, {
            type: 'error',
            message: errMessage,
          })
        );
      } finally {
        if (chatRequestIdRef.current === requestId) {
          setMessages((prev) => cleanupAbortedAssistantMessage(prev, assistantMessageId));
          if (chatAbortRef.current === userController) {
            chatAbortRef.current = null;
          }
          if (activeAssistantIdRef.current === assistantMessageId) {
            activeAssistantIdRef.current = null;
            setActiveAssistantMessageId(null);
          }
          isLoadingChatRef.current = false;
          setIsLoadingChat(false);
          if (completedNormally) {
            setPoliteStatus(`Analisa ${formatChatContextLabel(effectiveContext)} selesai.`);
          }
        }
      }
    },
    [abortActiveChat]
  );

  const handleClearChat = useCallback(() => {
    abortActiveChat();
    const nextContext: ChatSessionContext = { mode: 'ticker', ticker: currentTickerRef.current };
    setChatContext(nextContext);
    chatContextRef.current = nextContext;
    setMessages([]);
    messagesRef.current = [];
    setErrorAlert('');
    setPoliteStatus('Riwayat chat dibersihkan.');
  }, [abortActiveChat]);

  const handleSelectAndAnalyze = useCallback(
    (ticker: string) => {
      const clean = sanitizeTickerInput(ticker);
      if (!clean) return;
      shouldFocusChatRef.current = true;
      const shouldReset =
        clean !== currentTickerRef.current || chatContextRef.current.mode !== 'ticker';
      handleSendMessage(`${clean} fase 1 wave count invalidation trading plan`, {
        mode: 'ticker',
        ticker: clean,
        resetContext: shouldReset,
        abortExisting: true,
        scrollToChat: true,
      });
    },
    [handleSendMessage]
  );

  const handleAnalyzeScreener = useCallback(
    (prompt: string, tickers: string[], filterLabel: string) => {
      shouldFocusChatRef.current = true;
      handleSendMessage(prompt, {
        mode: 'screener',
        screenerTickers: tickers,
        screenerLabel: filterLabel,
        resetContext: true,
        abortExisting: true,
        scrollToChat: true,
      });
    },
    [handleSendMessage]
  );

  const handleSingleTickerPrompt = useCallback(
    (prompt: string) => {
      handleSendMessage(prompt, {
        mode: 'ticker',
        ticker: currentTickerRef.current,
        scrollToChat: true,
      });
    },
    [handleSendMessage]
  );

  const isAwaitingFirstToken =
    isLoadingChat &&
    !messages.some((m) => m.id === activeAssistantMessageId && m.content.trim().length > 0);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype) {
      return;
    }
    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % VIEW_TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + VIEW_TABS.length) % VIEW_TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = VIEW_TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = VIEW_TABS[nextIndex];
    setViewMode(nextTab.id);
    document.getElementById(`view-tab-${nextTab.id}`)?.focus();
  };

  const renderTabIcon = (id: TerminalViewMode, isSelected: boolean) => {
    const toneClass = isSelected
      ? 'text-current'
      : id === 'wave'
        ? 'text-[#9ee0f6]'
        : id === 'chart'
          ? 'text-[#f6d95e]'
          : 'text-mint';
    if (id === 'split') return <Columns className={`w-3.5 h-3.5 ${toneClass} shrink-0`} aria-hidden="true" />;
    if (id === 'wave') return <Compass className={`w-3.5 h-3.5 ${toneClass} shrink-0`} aria-hidden="true" />;
    if (id === 'chart') return <LineChart className={`w-3.5 h-3.5 ${toneClass} shrink-0`} aria-hidden="true" />;
    return <MessageSquare className={`w-3.5 h-3.5 ${toneClass} shrink-0`} aria-hidden="true" />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-terminal-950 text-terminal-200">
      {/* Centralized Screen-Reader Live Regions (outside modal dialogs) */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {politeStatus}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {errorAlert}
      </div>

      {/* Sticky Header with Ticker Search and 4-Phase Actions */}
      <Header
        currentTicker={currentTicker}
        onSelectTicker={handleSelectTicker}
        onTriggerPhase={handleSingleTickerPrompt}
        onOpenBroksumModal={() => setIsBroksumModalOpen(true)}
        onOpenScreenerModal={() => setIsScreenerModalOpen(true)}
        hasBroksumData={!!currentBroksumText.trim()}
        isLoading={isLoadingChat}
      />

      {/* Hybrid App Shell: Left Rail (Desktop) + Main Bento Terminal + Bottom Dock (Mobile) */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 pt-3.5 pb-24 lg:pb-6 flex items-start gap-4">
        <TerminalRail
          activeRoute="terminal"
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          onOpenScreenerModal={() => setIsScreenerModalOpen(true)}
          onOpenBroksumModal={() => setIsBroksumModalOpen(true)}
          hasBroksumData={!!currentBroksumText.trim()}
          glossaryCount={ALL_GLOSSARY_ENTRIES.length}
        />

        <main className="flex-1 min-w-0 flex flex-col gap-3.5">
          {/* Top View Mode Tablist */}
          <div className="flex items-center justify-between bg-terminal-900 px-2 py-1.5 rounded-xl border-[1.5px] border-terminal-700 shadow-tactile-xs gap-3">
            <div
              role="tablist"
              aria-label="Mode tampilan terminal"
              {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
              className="flex items-center gap-1.5 overflow-x-auto scrollbar-none min-w-0"
            >
              {VIEW_TABS.map((tab, idx) => {
                const isSelected = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`view-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    {...(isSelected ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
                    onClick={() => setViewMode(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    title={
                      tab.id === 'wave'
                        ? 'Plotting Proyeksi Gelombang Elliott Wave 1-2-3-4-5 & Fibonacci Targets'
                        : undefined
                    }
                    className={`terminal-tab tactile-focus min-h-[34px] shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors duration-150 ${
                      isSelected ? tab.activeClass : tab.inactiveClass
                    }`}
                  >
                    {renderTabIcon(tab.id, isSelected)}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-mono text-terminal-400 pr-2 hidden sm:flex items-center gap-1.5 shrink-0 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-mint" aria-hidden="true" />
              <span>Simbol:</span>
              <span className="text-mint font-bold">
                {normalizeComparableTicker(currentTicker) === 'IHSG'
                  ? 'IDX:COMPOSITE'
                  : `IDX:${currentTicker}`}
              </span>
            </div>
          </div>

          <TerminalWorkspace
            viewMode={viewMode}
            currentTicker={currentTicker}
            stockData={stockData}
            isLoadingData={isLoadingData}
            showBandarmology={showBandarmology}
            messages={messages}
            isLoadingChat={isLoadingChat}
            isAwaitingFirstToken={isAwaitingFirstToken}
            chatContext={chatContext}
            chatDraft={chatDraft}
            onChatDraftChange={setChatDraft}
            chartUiState={chartUiState}
            onChartUiStateChange={setChartUiState}
            chatRegionRef={chatRegionRef}
            onSendMessage={(msg) => handleSendMessage(msg)}
            onClearChat={handleClearChat}
            onAbortChat={() => abortActiveChat(true)}
            onSelectAndAnalyze={handleSelectAndAnalyze}
            onSingleTickerPrompt={handleSingleTickerPrompt}
            onViewWaveChart={() => setViewMode('wave')}
            onOpenBroksumModal={() => setIsBroksumModalOpen(true)}
            onRefreshMarketData={handleRefreshMarketData}
          />
        </main>
      </div>

      {/* Broksum Drawer / Modal */}
      <BroksumModal
        isOpen={isBroksumModalOpen}
        onClose={() => setIsBroksumModalOpen(false)}
        broksumText={currentBroksumText}
        onSaveBroksum={handleSaveBroksum}
        onAnalyzeBroksum={(prompt, savedText) => {
          shouldFocusChatRef.current = true;
          handleSendMessage(prompt, {
            mode: 'ticker',
            ticker: currentTickerRef.current,
            broksumOverride: savedText,
            abortExisting: true,
            scrollToChat: true,
          });
        }}
        onSelectTicker={handleSelectTicker}
        currentTicker={currentTicker}
      />

      {/* Screener MaX (Kompas 100) Modal */}
      <ScreenerModal
        isOpen={isScreenerModalOpen}
        onClose={() => setIsScreenerModalOpen(false)}
        onSelectAndAnalyze={handleSelectAndAnalyze}
        onAnalyzeScreener={handleAnalyzeScreener}
      />
    </div>
  );
}
