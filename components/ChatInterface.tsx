'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Bot,
  User,
  Sparkles,
  RefreshCw,
  Layers,
  TrendingUp,
  ShieldAlert,
  Square,
} from 'lucide-react';
import {
  type ChatMessage,
  type ChatSessionContext,
  formatChatContextLabel,
} from '@/lib/chat-context';

export type Message = ChatMessage;

interface ChatInterfaceProps {
  messages: ChatMessage[];
  isLoading: boolean;
  isAwaitingFirstToken: boolean;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  onAbortChat: () => void;
  onSelectAndAnalyze: (ticker: string) => void;
  currentTicker: string;
  chatContext: ChatSessionContext;
  className?: string;
  draftInput?: string;
  onDraftChange?: (value: string) => void;
}

export default function ChatInterface({
  messages,
  isLoading,
  isAwaitingFirstToken,
  onSendMessage,
  onClearChat,
  onAbortChat,
  onSelectAndAnalyze,
  currentTicker,
  chatContext,
  className = 'h-[calc(100dvh-188px)] min-h-[460px] max-h-[820px]',
  draftInput,
  onDraftChange,
}: ChatInterfaceProps) {
  const [localInput, setLocalInput] = useState('');
  const input = draftInput !== undefined ? draftInput : localInput;
  const setInput = onDraftChange ?? setLocalInput;
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevVisibleCountRef = useRef(0);

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.role === 'user' || m.content.trim().length > 0),
    [messages]
  );

  useEffect(() => {
    const container = scrollContainerRef.current;
    const endEl = messagesEndRef.current;
    if (!container || !endEl) return;

    const prevCount = prevVisibleCountRef.current;
    prevVisibleCountRef.current = visibleMessages.length;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const isNearBottom = distanceFromBottom < 140;
    const hasNewMessage = visibleMessages.length > prevCount;
    const latestMsg = visibleMessages[visibleMessages.length - 1];

    if (!isNearBottom && !(hasNewMessage && latestMsg?.role === 'user')) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const behavior: ScrollBehavior =
      hasNewMessage && !prefersReducedMotion ? 'smooth' : 'auto';
    endEl.scrollIntoView({ behavior, block: 'end' });
  }, [visibleMessages, isAwaitingFirstToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  const lastMessage = visibleMessages[visibleMessages.length - 1];
  const showQuickActions = Boolean(
    lastMessage && lastMessage.role === 'assistant' && !isLoading
  );
  const contextLabel = formatChatContextLabel(chatContext);
  const headerTitle =
    chatContext.mode === 'screener'
      ? 'Analisa Screener:'
      : chatContext.mode === 'general'
      ? 'Analisa Umum:'
      : 'Analisa Aktif:';
  const activeSingleTicker =
    chatContext.mode === 'ticker' ? chatContext.ticker : currentTicker;

  return (
    <div className={`flex flex-col min-w-0 bg-terminal-950 border border-terminal-800 rounded-xl overflow-hidden shadow-2xl ${className}`}>
      {/* Chat Top Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-terminal-800 bg-terminal-900/60 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="text-xs font-mono font-medium text-slate-200 truncate">
            {headerTitle}{' '}
            <span
              className={`font-bold ${
                chatContext.mode === 'screener' ? 'text-indigo-400' : 'text-cyan-400'
              }`}
            >
              {contextLabel}
            </span>
          </span>
          <span
            className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse shrink-0"
            aria-hidden="true"
          ></span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isLoading && (
            <button
              type="button"
              onClick={onAbortChat}
              aria-label="Hentikan analisa Gemini"
              className="min-h-[32px] flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-800/70 text-[11px] text-rose-300 hover:bg-rose-900/60 transition-colors duration-150 motion-safe:active:scale-[0.98]"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Hentikan</span>
            </button>
          )}
          {visibleMessages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="min-h-[32px] flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-slate-200 hover:bg-terminal-850/60 transition-colors duration-150"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Bersihkan Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4 chat-scroll-region">
        {visibleMessages.length === 0 && !isAwaitingFirstToken ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-4 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-xl bg-cyan-950/60 border border-cyan-800/80 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-950/40">
              <Sparkles className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">Selamat Datang di Gemini IDX Pro</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Asisten Analisa Saham Indonesia berbasis disiplin{' '}
                <span className="text-cyan-400">Elliott Wave</span>,{' '}
                <span className="text-amber-400">Fibonacci Confluence</span>, dan{' '}
                <span className="text-purple-400">Bandarmology</span>.
              </p>
            </div>

            <div className="w-full space-y-2 pt-2">
              <p className="text-[11px] text-slate-500 font-mono">Pilih perintah awal:</p>
              <div className="grid grid-cols-1 gap-1.5 text-xs text-left">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    onSendMessage(`${currentTicker} fase 1 step auto mendalam konservatif`)
                  }
                  className="p-2.5 rounded-lg bg-terminal-900 hover:bg-terminal-850 border border-terminal-800 hover:border-cyan-500/40 text-slate-200 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  <Layers className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>
                    Mulai <span className="font-semibold text-emerald-400">Fase 1:</span> Elliott Wave{' '}
                    {currentTicker}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    onSendMessage(`${currentTicker} fase 4 complete trading plan entry sl tp`)
                  }
                  className="p-2.5 rounded-lg bg-terminal-900 hover:bg-terminal-850 border border-terminal-800 hover:border-purple-500/40 text-slate-200 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  <ShieldAlert className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                  <span>
                    Buat <span className="font-semibold text-purple-400">Trading Plan</span>{' '}
                    {currentTicker} (Entry & SL)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSelectAndAnalyze('IHSG')}
                  className="p-2.5 rounded-lg bg-terminal-900 hover:bg-terminal-850 border border-terminal-800 hover:border-cyan-500/40 text-slate-200 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  <TrendingUp className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span>
                    Analisa <span className="font-semibold text-cyan-400">IHSG</span> (Market Regime)
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          visibleMessages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 ${
                message.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {message.role === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-800/80 flex items-center justify-center shrink-0 mt-0.5 text-cyan-400">
                  <Bot className="w-4 h-4" aria-hidden="true" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm shadow-md ${
                  message.role === 'user'
                    ? 'bg-cyan-700 text-white font-medium rounded-tr-none'
                    : 'bg-terminal-900/90 border border-terminal-800 text-slate-200 rounded-tl-none prose-dark'
                }`}
              >
                {message.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{message.content}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      disallowedElements={['img']}
                      components={{
                        a: ({ href, children, ...props }) => (
                          <a
                            {...props}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300"
                          >
                            {children}
                          </a>
                        ),
                      }}
                    >
                      {message.content}
                    </ReactMarkdown>
                  </div>
                )}
              </div>

              {message.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-terminal-800 border border-terminal-700 flex items-center justify-center shrink-0 mt-0.5 text-slate-300">
                  <User className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
            </div>
          ))
        )}

        {/* Single Loading Indicator shown only until first visible assistant token arrives */}
        {isAwaitingFirstToken && (
          <div className="flex gap-3 items-start motion-safe:animate-pulse">
            <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-800/80 flex items-center justify-center text-cyan-400 shrink-0">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="bg-terminal-900/90 border border-terminal-800 rounded-xl px-4 py-3 text-xs font-mono text-cyan-400 flex flex-col gap-2">
              <span>Gemini sedang membedah struktur data {contextLabel}...</span>
              <progress
                aria-label="Menunggu respon analisa Gemini"
                className="w-40 h-1.5 rounded-full overflow-hidden accent-cyan-400"
              />
            </div>
          </div>
        )}

        {/* Follow-up Quick Action Pills */}
        {showQuickActions && chatContext.mode === 'screener' && chatContext.tickers.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-mono">Bedah Saham Screener:</span>
            {chatContext.tickers.map((ticker) => (
              <button
                key={ticker}
                type="button"
                onClick={() => onSelectAndAnalyze(ticker)}
                className="px-2.5 py-1 text-xs rounded-full bg-indigo-950/60 border border-indigo-700/60 hover:bg-indigo-900/60 text-indigo-200 transition-colors font-mono"
              >
                Analisa {ticker}
              </button>
            ))}
          </div>
        )}

        {showQuickActions && chatContext.mode === 'ticker' && (
          <div className="pt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-mono">Langkah Lanjutan:</span>
            <button
              type="button"
              onClick={() => onSendMessage(`Lanjut fase 2 untuk ${activeSingleTicker} fibonacci targets`)}
              className="px-2.5 py-1 text-xs rounded-full bg-cyan-950/60 border border-cyan-800/60 hover:bg-cyan-900/60 text-cyan-300 transition-colors"
            >
              Lanjut Fase 2 (Fibonacci)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Lanjut fase 3 untuk ${activeSingleTicker} bandarmology dan volume`)
              }
              className="px-2.5 py-1 text-xs rounded-full bg-amber-950/60 border border-amber-800/60 hover:bg-amber-900/60 text-amber-300 transition-colors"
            >
              Lanjut Fase 3 (Bandarmology)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Lanjut fase 4 untuk ${activeSingleTicker} complete trading plan`)
              }
              className="px-2.5 py-1 text-xs rounded-full bg-purple-950/60 border border-purple-800/60 hover:bg-purple-900/60 text-purple-300 transition-colors"
            >
              Lanjut Fase 4 (Trading Plan)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Bandingkan pergerakan ${activeSingleTicker} terhadap IHSG`)
              }
              className="px-2.5 py-1 text-xs rounded-full bg-terminal-900 border border-terminal-700 hover:bg-terminal-800 text-slate-300 transition-colors"
            >
              Korelasi vs IHSG
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div className="p-3 border-t border-terminal-800 bg-terminal-900/80">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor="chat-prompt-input" className="sr-only">
            Tulis pertanyaan analisa saham
          </label>
          <input
            id="chat-prompt-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              chatContext.mode === 'screener'
                ? 'Tanyakan perbandingan atau pilih ticker screener di atas...'
                : `Tanyakan analisa saham ${activeSingleTicker} (contoh: "Fase 1 wave count", "Hitung SL & TP", atau pertanyaan bebas)...`
            }
            aria-label={`Pertanyaan analisa untuk ${contextLabel}`}
            disabled={isLoading}
            className="flex-1 bg-terminal-950 border border-terminal-700 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="Kirim pesan analisa"
            className="p-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-50 transition-colors shadow-md shadow-cyan-950/40"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
        <div className="flex items-center justify-between mt-2 px-1 text-[10px] text-slate-500">
          <span>Tekan Enter untuk mengirim</span>
          <span className="font-mono">Google Gemini Pro + Yahoo Finance Live</span>
        </div>
      </div>
    </div>
  );
}
