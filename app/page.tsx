'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Header from '@/components/Header';
import TradingPlanCard from '@/components/TradingPlanCard';
import ChatInterface from '@/components/ChatInterface';
import BroksumModal from '@/components/BroksumModal';
import ScreenerModal from '@/components/ScreenerModal';
import TradingViewWidget from '@/components/TradingViewWidget';
import ElliottWaveChart from '@/components/ElliottWaveChart';
import BandarmologyWidget from '@/components/BandarmologyWidget';
import { StockQuoteData } from '@/lib/yahoo-finance';
import {
  type ChatMode,
  type ChatSessionContext,
  type ChatMessage,
  formatChatContextLabel,
  normalizeComparableTicker,
  parseSseChunkLines,
  applySseEventToMessages,
  cleanupAbortedAssistantMessage,
  shouldAcceptMetaStockData,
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

type TerminalViewMode = 'split' | 'wave' | 'chart' | 'chat';

const VIEW_TABS: Array<{ id: TerminalViewMode; label: string; activeClass: string; inactiveClass: string }> = [
  {
    id: 'split',
    label: 'Split View (Chart + Chat)',
    activeClass: 'bg-cyan-700/90 text-white shadow-sm shadow-cyan-950 font-semibold',
    inactiveClass: 'text-slate-300 hover:text-white hover:bg-terminal-850',
  },
  {
    id: 'wave',
    label: 'Proyeksi Elliott Wave',
    activeClass: 'bg-purple-600/90 text-white shadow-sm shadow-purple-950 font-semibold',
    inactiveClass: 'text-purple-300 hover:text-white hover:bg-terminal-850',
  },
  {
    id: 'chart',
    label: 'TradingView Live',
    activeClass: 'bg-amber-600/90 text-white shadow-sm shadow-amber-950 font-semibold',
    inactiveClass: 'text-slate-300 hover:text-slate-100 hover:bg-terminal-850',
  },
  {
    id: 'chat',
    label: 'Analisa AI Pro',
    activeClass: 'bg-cyan-600/90 text-white shadow-sm shadow-cyan-950 font-semibold',
    inactiveClass: 'text-slate-300 hover:text-slate-100 hover:bg-terminal-850',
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
  const [politeStatus, setPoliteStatus] = useState('');
  const [errorAlert, setErrorAlert] = useState('');

  const currentTickerRef = useRef(currentTicker);
  const chatContextRef = useRef(chatContext);
  const messagesRef = useRef(messages);
  const isLoadingChatRef = useRef(isLoadingChat);
  const broksumByTickerRef = useRef(broksumByTicker);
  const activeAssistantIdRef = useRef<string | null>(activeAssistantMessageId);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatRequestIdRef = useRef(0);
  const messageSeqRef = useRef(0);
  const chatRegionRef = useRef<HTMLDivElement>(null);
  const shouldFocusChatRef = useRef(false);

  currentTickerRef.current = currentTicker;
  chatContextRef.current = chatContext;
  messagesRef.current = messages;
  isLoadingChatRef.current = isLoadingChat;
  broksumByTickerRef.current = broksumByTicker;
  activeAssistantIdRef.current = activeAssistantMessageId;

  const currentBroksumKey = normalizeComparableTicker(currentTicker) || 'BBCA';
  const currentBroksumText = broksumByTicker[currentBroksumKey] ?? '';

  // Fetch real-time market data whenever ticker changes, aborting stale requests
  const loadMarketData = useCallback(async (ticker: string, signal?: AbortSignal) => {
    setStockData(null);
    setIsLoadingData(true);
    try {
      const res = await fetch(`/api/market-data?ticker=${encodeURIComponent(ticker)}`, { signal });
      const json = await res.json();
      if (signal?.aborted) return;
      if (json.ok && json.data) {
        setStockData(json.data);
      } else {
        console.warn('Failed to load market data:', json.message);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('Error fetching market data:', err);
    } finally {
      if (!signal?.aborted) {
        setIsLoadingData(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadMarketData(currentTicker, controller.signal);
    return () => controller.abort();
  }, [currentTicker, loadMarketData]);

  // Shift focus to chat only after native <dialog> has closed and returned focus
  useEffect(() => {
    if (!isScreenerModalOpen && !isBroksumModalOpen && shouldFocusChatRef.current) {
      shouldFocusChatRef.current = false;
      chatRegionRef.current?.focus();
    }
  }, [isScreenerModalOpen, isBroksumModalOpen]);

  // Clean up any active chat stream on unmount
  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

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
      const clean = newTicker.trim().toUpperCase();
      if (!clean || (clean === currentTickerRef.current && chatContextRef.current.mode === 'ticker')) {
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
        const targetTicker = (
          options?.ticker ??
          (chatContextRef.current.mode === 'ticker'
            ? chatContextRef.current.ticker
            : currentTickerRef.current)
        )
          .trim()
          .toUpperCase();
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
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            prompt: trimmed,
            mode: effectiveMode,
            ticker: effectiveMode === 'ticker' ? effectiveTicker : null,
            screenerTickers: effectiveContext.mode === 'screener' ? effectiveContext.tickers : undefined,
            broksumText: effectiveBroksum,
            history: effectiveHistory,
          }),
        });

        if (chatRequestIdRef.current !== requestId) return;

        if (!res.ok) {
          const errorJson = await res.json().catch(() => ({}));
          throw new Error(errorJson.message || `Server error: ${res.status}`);
        }

        if (!res.body) {
          throw new Error('ReadableStream not supported by browser.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let pendingText = '';
        let hasRenderedAssistant = false;
        let lastFlush = 0;

        const flushText = (force = false) => {
          if (!pendingText || chatRequestIdRef.current !== requestId) return;
          const now = Date.now();
          if (force || !hasRenderedAssistant || now - lastFlush >= 60) {
            const chunkToApply = pendingText;
            pendingText = '';
            hasRenderedAssistant = true;
            lastFlush = now;
            setMessages((prev) =>
              applySseEventToMessages(prev, assistantMessageId, {
                type: 'text',
                content: chunkToApply,
              })
            );
          }
        };

        const processEvents = (events: Array<Record<string, unknown>>) => {
          for (const parsed of events) {
            if (chatRequestIdRef.current !== requestId) return;

            if (parsed.type === 'meta' && parsed.stockData && typeof parsed.stockData === 'object') {
              const incoming = parsed.stockData as StockQuoteData;
              if (shouldAcceptMetaStockData(effectiveContext, incoming, effectiveTicker)) {
                setStockData((prev) => ({ ...(prev || {}), ...incoming }));
              }
            } else if (parsed.type === 'text' && typeof parsed.content === 'string') {
              pendingText += parsed.content;
              flushText(false);
            } else if (parsed.type === 'error') {
              flushText(true);
              const errMsg =
                typeof parsed.message === 'string' && parsed.message.trim()
                  ? parsed.message
                  : 'Stream generation failed.';
              setErrorAlert(errMsg);
              setMessages((prev) =>
                applySseEventToMessages(prev, assistantMessageId, {
                  type: 'error',
                  message: errMsg,
                })
              );
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (chatRequestIdRef.current !== requestId) {
            await reader.cancel().catch(() => {});
            return;
          }

          if (done) {
            const finalDecoded = decoder.decode();
            const flushed = parseSseChunkLines(buffer, finalDecoded, true);
            buffer = flushed.remainingBuffer;
            processEvents(flushed.events);
            break;
          }

          const decoded = decoder.decode(value, { stream: true });
          const parsedChunk = parseSseChunkLines(buffer, decoded, false);
          buffer = parsedChunk.remainingBuffer;
          processEvents(parsedChunk.events);
        }

        flushText(true);
        completedNormally = true;
      } catch (err: any) {
        if (chatRequestIdRef.current !== requestId) return;

        if (err?.name === 'AbortError') {
          setMessages((prev) => cleanupAbortedAssistantMessage(prev, assistantMessageId));
          return;
        }

        const errMessage =
          err?.name === 'TimeoutError'
            ? 'Permintaan ke Gemini melebihi batas waktu (90 detik). Silakan coba lagi.'
            : err?.message || 'Periksa koneksi atau konfigurasi GEMINI_API_KEY.';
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
      const clean = ticker.trim().toUpperCase();
      if (!clean) return;
      shouldFocusChatRef.current = true;
      const shouldReset =
        clean !== currentTickerRef.current || chatContextRef.current.mode !== 'ticker';
      handleSendMessage(`${clean} fase 1 wave count invalidation trading plan`, {
        mode: 'ticker',
        ticker: clean,
        resetContext: shouldReset,
        abortExisting: true,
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
      });
    },
    [handleSendMessage]
  );

  const handleSingleTickerPrompt = useCallback(
    (prompt: string) => {
      handleSendMessage(prompt, {
        mode: 'ticker',
        ticker: currentTickerRef.current,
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

  const renderTabIcon = (id: TerminalViewMode) => {
    if (id === 'split') return <Columns className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />;
    if (id === 'wave') return <Compass className="w-3.5 h-3.5 text-purple-300 shrink-0" aria-hidden="true" />;
    if (id === 'chart') return <LineChart className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />;
    return <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-terminal-950 text-slate-100">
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

      {/* Main 1-Page Bento Terminal Layout */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Top View Mode Tablist */}
        <div className="lg:col-span-12 flex items-center justify-between bg-terminal-900/60 px-2 py-1.5 rounded-xl border border-terminal-800 gap-3">
          <div
            role="tablist"
            aria-label="Mode tampilan terminal"
            {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
            className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0"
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
                  className={`terminal-tab min-h-[34px] shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 motion-safe:active:scale-[0.98] ${
                    isSelected ? tab.activeClass : tab.inactiveClass
                  }`}
                >
                  {renderTabIcon(tab.id)}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-mono text-slate-400 pr-2 hidden sm:block shrink-0 tabular-nums">
            Simbol:{' '}
            <span className="text-amber-400 font-bold">
              {currentTicker === 'IHSG' ? 'IDX:COMPOSITE' : `IDX:${currentTicker}`}
            </span>
          </div>
        </div>

        {/* Main Workspace Panel (Side-by-side Split on xl+, Single Focus on other tabs) */}
        {viewMode === 'split' ? (
          <div
            role="tabpanel"
            aria-labelledby="view-tab-split"
            className="lg:col-span-8 xl:col-span-9 min-w-0 grid grid-cols-1 xl:grid-cols-9 gap-3.5 items-stretch"
          >
            <div className="xl:col-span-5 min-w-0 terminal-pane h-[430px] xl:h-[calc(100dvh-188px)] xl:min-h-[470px] xl:max-h-[780px]">
              <ElliottWaveChart
                stockData={stockData}
                currentTicker={currentTicker}
                onSendToChat={handleSingleTickerPrompt}
                height="auto"
              />
            </div>
            <div
              ref={chatRegionRef}
              tabIndex={-1}
              className="xl:col-span-4 min-w-0 terminal-pane outline-none"
            >
              <ChatInterface
                messages={messages}
                isLoading={isLoadingChat}
                isAwaitingFirstToken={isAwaitingFirstToken}
                onSendMessage={(msg) => handleSendMessage(msg)}
                onClearChat={handleClearChat}
                onAbortChat={() => abortActiveChat(true)}
                onSelectAndAnalyze={handleSelectAndAnalyze}
                currentTicker={currentTicker}
                chatContext={chatContext}
                className="h-[500px] xl:h-[calc(100dvh-188px)] xl:min-h-[470px] xl:max-h-[780px]"
              />
            </div>
          </div>
        ) : (
          <section
            role="tabpanel"
            aria-labelledby={`view-tab-${viewMode}`}
            className="lg:col-span-8 xl:col-span-9 min-w-0 terminal-pane"
          >
            {viewMode === 'chat' && (
              <div ref={chatRegionRef} tabIndex={-1} className="outline-none">
                <ChatInterface
                  messages={messages}
                  isLoading={isLoadingChat}
                  isAwaitingFirstToken={isAwaitingFirstToken}
                  onSendMessage={(msg) => handleSendMessage(msg)}
                  onClearChat={handleClearChat}
                  onAbortChat={() => abortActiveChat(true)}
                  onSelectAndAnalyze={handleSelectAndAnalyze}
                  currentTicker={currentTicker}
                  chatContext={chatContext}
                  className="h-[calc(100dvh-188px)] min-h-[480px] max-h-[820px]"
                />
              </div>
            )}

            {viewMode === 'wave' && (
              <div className="h-[540px] xl:h-[calc(100dvh-188px)] min-h-[480px] max-h-[820px]">
                <ElliottWaveChart
                  stockData={stockData}
                  currentTicker={currentTicker}
                  onSendToChat={handleSingleTickerPrompt}
                  height="auto"
                />
              </div>
            )}

            {viewMode === 'chart' && (
              <div className="h-[calc(100dvh-188px)] min-h-[500px]">
                <TradingViewWidget ticker={currentTicker} height="100%" />
              </div>
            )}
          </section>
        )}

        {/* Right Column: Live Technicals & Bandarmology Snapshot */}
        <aside className="lg:col-span-4 xl:col-span-3 min-w-0 terminal-pane space-y-3.5">
          <TradingPlanCard
            stockData={stockData}
            isLoadingData={isLoadingData}
            onAnalyze={handleSingleTickerPrompt}
            onViewWaveChart={() => setViewMode('wave')}
            isSplitView={viewMode === 'split'}
          />

          <BandarmologyWidget
            currentTicker={currentTicker}
            onOpenBroksumModal={() => setIsBroksumModalOpen(true)}
            onAnalyzeWithAi={handleSingleTickerPrompt}
          />

          {viewMode === 'chart' && (
            <div className="bg-terminal-900/60 border border-terminal-800 rounded-xl p-4 text-xs text-slate-400 space-y-2">
              <h4 className="font-semibold text-slate-200 text-xs font-mono">
                Fitur Interaktif TradingView:
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-400">
                <li>Pilih timeframe lilin (1D, 1W, 1M, 15m).</li>
                <li>Tersedia indikator bawaan (RSI, MACD, Moving Averages, Volume).</li>
                <li>Alat gambar tren (Trendline, Fibonacci Retracement, Elliott Wave drawing).</li>
                <li>Otomatis sinkron saat Anda mencari emiten baru.</li>
              </ul>
            </div>
          )}
        </aside>
      </main>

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
