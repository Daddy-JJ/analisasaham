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
import IconTile from './IconTile';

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
  const prevVisibleCountRef = useRef(0);

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.role === 'user' || m.content.trim().length > 0),
    [messages]
  );

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const prevCount = prevVisibleCountRef.current;
    prevVisibleCountRef.current = visibleMessages.length;

    if (visibleMessages.length === 0 && !isAwaitingFirstToken) {
      return;
    }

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
    container.scrollTo({ top: container.scrollHeight, behavior });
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
    <div className={`flex flex-col min-w-0 terminal-card rounded-xl overflow-hidden ${className}`}>
      {/* Chat Top Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-terminal-800 terminal-dot-grid bg-terminal-900 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconTile icon={Bot} tone="mint" size="sm" />
          <span className="text-xs font-mono font-medium text-terminal-200 truncate">
            {headerTitle}{' '}
            <span
              className={`font-bold ${
                chatContext.mode === 'screener' ? 'text-[#c5baf8]' : 'text-mint'
              }`}
            >
              {contextLabel}
            </span>
          </span>
          <span
            className="w-1.5 h-1.5 rounded-full bg-mint motion-safe:animate-pulse shrink-0"
            aria-hidden="true"
          ></span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isLoading && (
            <button
              type="button"
              onClick={onAbortChat}
              aria-label="Hentikan analisa Gemini"
              className="tactile-btn tactile-focus min-h-[32px] flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-700/80 text-[11px] text-rose-200 hover:bg-rose-900/70"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Hentikan</span>
            </button>
          )}
          {visibleMessages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="tactile-focus min-h-[32px] flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-terminal-400 hover:text-terminal-200 hover:bg-terminal-850 border border-transparent hover:border-terminal-700 transition-colors duration-150"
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
            <IconTile icon={Sparkles} tone="mint" size="md" />
            <div>
              <h3 className="text-base font-extrabold text-terminal-200 tracking-tight">Gemini IDX Pro Copilot</h3>
              <p className="text-xs text-terminal-400 mt-1 leading-relaxed">
                Asisten Analisa Saham Indonesia berbasis disiplin{' '}
                <span className="text-mint font-medium">Elliott Wave</span>,{' '}
                <span className="text-wave font-medium">Fibonacci Confluence</span>, dan{' '}
                <span className="text-amber-300 font-medium">Bandarmology</span>.
              </p>
            </div>

            <div className="w-full space-y-2 pt-2">
              <p className="text-[11px] text-terminal-400 font-mono uppercase tracking-wider">Perintah Cepat:</p>
              <div className="grid grid-cols-1 gap-2 text-xs text-left">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    onSendMessage(`${currentTicker} fase 1 step auto mendalam konservatif`)
                  }
                  className="tactile-btn tactile-focus p-2.5 rounded-xl bg-terminal-950 hover:bg-terminal-850 border-[1.5px] border-terminal-700 hover:border-mint/70 text-terminal-200 shadow-tactile-xs flex items-center gap-2.5 disabled:opacity-50"
                >
                  <IconTile icon={Layers} tone="mint" size="xs" />
                  <span>
                    Mulai <span className="font-bold text-mint">Fase 1:</span> Elliott Wave{' '}
                    {currentTicker}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    onSendMessage(`${currentTicker} fase 4 complete trading plan entry sl tp`)
                  }
                  className="tactile-btn tactile-focus p-2.5 rounded-xl bg-terminal-950 hover:bg-terminal-850 border-[1.5px] border-terminal-700 hover:border-amber-400/70 text-terminal-200 shadow-tactile-xs flex items-center gap-2.5 disabled:opacity-50"
                >
                  <IconTile icon={ShieldAlert} tone="amber" size="xs" />
                  <span>
                    Buat <span className="font-bold text-amber-300">Trading Plan</span>{' '}
                    {currentTicker} (Entry &amp; SL)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSelectAndAnalyze('IHSG')}
                  className="tactile-btn tactile-focus p-2.5 rounded-xl bg-terminal-950 hover:bg-terminal-850 border-[1.5px] border-terminal-700 hover:border-wave/70 text-terminal-200 shadow-tactile-xs flex items-center gap-2.5 disabled:opacity-50"
                >
                  <IconTile icon={TrendingUp} tone="sky" size="xs" />
                  <span>
                    Analisa <span className="font-bold text-wave">IHSG</span> (Market Regime)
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
                <IconTile icon={Bot} tone="mint" size="xs" className="mt-0.5" />
              )}

              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                  message.role === 'user'
                    ? 'bg-terminal-850 border-[1.5px] border-mint/55 text-terminal-200 font-medium shadow-tactile-xs'
                    : 'bg-terminal-950/95 border border-terminal-800 text-terminal-200 prose-dark shadow-tactile-xs'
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
                            className="text-mint underline underline-offset-2 hover:text-mint-light"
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
                <IconTile icon={User} tone="neutral" size="xs" className="mt-0.5" />
              )}
            </div>
          ))
        )}

        {/* Single Loading Indicator shown only until first visible assistant token arrives */}
        {isAwaitingFirstToken && (
          <div className="flex gap-3 items-start motion-safe:animate-pulse">
            <IconTile icon={Bot} tone="mint" size="xs" />
            <div className="bg-terminal-950 border border-mint/40 rounded-xl px-4 py-3 text-xs font-mono text-mint flex flex-col gap-2">
              <span>Gemini sedang membedah struktur data {contextLabel}...</span>
              <progress
                aria-label="Menunggu respon analisa Gemini"
                className="w-40 h-1.5 rounded-full overflow-hidden accent-mint"
              />
            </div>
          </div>
        )}

        {/* Follow-up Quick Action Pills */}
        {showQuickActions && chatContext.mode === 'screener' && chatContext.tickers.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-terminal-400 font-mono">Bedah Saham Screener:</span>
            {chatContext.tickers.map((ticker) => (
              <button
                key={ticker}
                type="button"
                onClick={() => onSelectAndAnalyze(ticker)}
                className="tactile-focus px-2.5 py-1 text-xs rounded-lg bg-terminal-850 border border-terminal-700 hover:border-mint text-mint transition-colors font-mono"
              >
                Analisa {ticker}
              </button>
            ))}
          </div>
        )}

        {showQuickActions && chatContext.mode === 'ticker' && (
          <div className="pt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-terminal-400 font-mono">Langkah Lanjutan:</span>
            <button
              type="button"
              onClick={() => onSendMessage(`Lanjut fase 2 untuk ${activeSingleTicker} fibonacci targets`)}
              className="tactile-focus px-2.5 py-1 text-xs rounded-lg bg-terminal-950 border border-wave/50 hover:border-wave text-wave-light transition-colors"
            >
              Lanjut Fase 2 (Fibonacci)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Lanjut fase 3 untuk ${activeSingleTicker} bandarmology dan volume`)
              }
              className="tactile-focus px-2.5 py-1 text-xs rounded-lg bg-terminal-950 border border-bandar/50 hover:border-bandar text-amber-300 transition-colors"
            >
              Lanjut Fase 3 (Bandarmology)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Lanjut fase 4 untuk ${activeSingleTicker} complete trading plan`)
              }
              className="tactile-focus px-2.5 py-1 text-xs rounded-lg bg-terminal-950 border border-mint/50 hover:border-mint text-mint transition-colors"
            >
              Lanjut Fase 4 (Trading Plan)
            </button>
            <button
              type="button"
              onClick={() =>
                onSendMessage(`Bandingkan pergerakan ${activeSingleTicker} terhadap IHSG`)
              }
              className="tactile-focus px-2.5 py-1 text-xs rounded-lg bg-terminal-950 border border-terminal-700 hover:border-terminal-600 text-terminal-200 transition-colors"
            >
              Korelasi vs IHSG
            </button>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className="p-3 border-t border-terminal-800 bg-terminal-900">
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
            className="flex-1 bg-terminal-950 border-[1.5px] border-terminal-700 rounded-lg px-3.5 py-2 text-sm text-terminal-200 placeholder-terminal-400/70 focus:outline-none focus:border-mint focus:ring-2 focus:ring-mint/20 transition-colors disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="Kirim pesan analisa"
            className="tactile-btn tactile-focus p-2.5 rounded-lg bg-mint hover:bg-mint-light text-mint-ink border border-ink shadow-tactile-xs disabled:opacity-50"
          >
            <Send className="w-4 h-4" strokeWidth={2.3} aria-hidden="true" />
          </button>
        </form>
        <div className="flex items-center justify-between mt-2 px-1 text-[10px] text-terminal-400">
          <span>Tekan Enter untuk mengirim</span>
          <span className="font-mono">Google Gemini Pro + Yahoo Finance Live</span>
        </div>
      </div>
    </div>
  );
}
