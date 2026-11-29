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
  const [viewMode, setViewMode] = useState<'chat' | 'wave' | 'chart' | 'split'>('chat');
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

      {/* Main 1-Page Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Chat and/or TradingView Chart (8 cols) */}
        <section className="lg:col-span-8 flex flex-col space-y-3">
          {/* View Mode Switcher */}
          <div className="flex items-center justify-between bg-terminal-900/60 p-1.5 rounded-lg border border-terminal-800 flex-wrap gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                onClick={() => setViewMode('chat')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'chat'
                    ? 'bg-cyan-600 text-white shadow-sm shadow-cyan-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-terminal-850'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Analisa AI Pro</span>
              </button>

              <button
                onClick={() => setViewMode('wave')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'wave'
                    ? 'bg-purple-600 text-white shadow-sm shadow-purple-950 font-semibold'
                    : 'text-purple-300 hover:text-white hover:bg-terminal-850'
                }`}
                title="Plotting Proyeksi Gelombang Elliott Wave 1-2-3-4-5 & Fibonacci Targets"
              >
                <Compass className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                <span>Proyeksi Elliott Wave</span>
              </button>

              <button
                onClick={() => setViewMode('chart')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'chart'
                    ? 'bg-amber-600 text-white shadow-sm shadow-amber-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-terminal-850'
                }`}
              >
                <LineChart className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>TradingView Live</span>
              </button>

              <button
                onClick={() => setViewMode('split')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'split'
                    ? 'bg-cyan-700 text-white shadow-sm shadow-cyan-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-terminal-850'
                }`}
              >
                <Columns className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                <span>Split View (Chat + Chart)</span>
              </button>
            </div>

            <div className="text-[11px] font-mono text-slate-400 pr-2 hidden sm:block">
              Simbol:{' '}
              <span className="text-amber-400 font-bold">
                {currentTicker === 'IHSG' ? 'IDX:COMPOSITE' : `IDX:${currentTicker}`}
              </span>
            </div>
          </div>

          {/* Conditional View Rendering */}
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
              />
            </div>
          )}

          {viewMode === 'wave' && (
            <div className="min-h-[560px]">
              <ElliottWaveChart
                stockData={stockData}
                currentTicker={currentTicker}
                onSendToChat={handleSingleTickerPrompt}
                height={540}
              />
            </div>
          )}

          {viewMode === 'chart' && (
            <div className="h-[calc(100vh-190px)] min-h-[500px]">
              <TradingViewWidget ticker={currentTicker} height="100%" />
            </div>
          )}

          {viewMode === 'split' && (
            <div className="flex flex-col space-y-3">
              <div className="min-h-[420px]">
                <ElliottWaveChart
                  stockData={stockData}
                  currentTicker={currentTicker}
                  onSendToChat={handleSingleTickerPrompt}
                  height={400}
                />
              </div>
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
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Live Technicals & Trading Plan Snapshot (4 cols) */}
        <aside className="lg:col-span-4 space-y-4">
          <TradingPlanCard
            stockData={stockData}
            isLoadingData={isLoadingData}
            onAnalyze={handleSingleTickerPrompt}
            onViewWaveChart={() => setViewMode('wave')}
          />

          <BandarmologyWidget
            currentTicker={currentTicker}
            onOpenBroksumModal={() => setIsBroksumModalOpen(true)}
            onAnalyzeWithAi={handleSingleTickerPrompt}
          />

          {/* Quick Info Box */}
          <div className="bg-terminal-900/60 border border-terminal-800 rounded-xl p-4 text-xs text-slate-400 space-y-2">
            <h4 className="font-semibold text-slate-200 text-xs font-mono flex items-center gap-1.5">
              <span>Fitur Interaktif TradingView:</span>
            </h4>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-400">
              <li>Pilih timeframe lilin (*1D, 1W, 1M, 15m*).</li>
              <li>Tersedia indikator bawaan (*RSI, MACD, Moving Averages, Volume*).</li>
              <li>Alat gambar tren (*Trendline, Fibonacci Retracement, Elliott Wave drawing*).</li>
              <li>Otomatis sinkron saat Anda mencari emiten baru.</li>
            </ul>
          </div>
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
