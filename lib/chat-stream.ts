import type { StockQuoteData } from './yahoo-finance';
import {
  type ChatMode,
  type ChatSessionContext,
  parseSseChunkLines,
  shouldAcceptMetaStockData,
} from './chat-context';

export interface StreamChatParams {
  prompt: string;
  mode: ChatMode;
  ticker: string | null;
  screenerTickers?: string[];
  broksumText: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: ChatSessionContext;
  signal: AbortSignal;
  isCurrentRequest: () => boolean;
  onMetaStockData: (incoming: StockQuoteData) => void;
  onTextChunk: (chunk: string) => void;
  onErrorEvent: (message: string) => void;
}

/**
 * Streams SSE events from POST /api/chat, batching rapid text deltas (~60ms)
 * and flushing trailing TextDecoder buffers cleanly on stream completion.
 */
export async function streamChatAnalysis(params: StreamChatParams): Promise<void> {
  const {
    prompt,
    mode,
    ticker,
    screenerTickers,
    broksumText,
    history,
    context,
    signal,
    isCurrentRequest,
    onMetaStockData,
    onTextChunk,
    onErrorEvent,
  } = params;

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      prompt,
      mode,
      ticker: mode === 'ticker' ? ticker : null,
      screenerTickers,
      broksumText,
      history,
    }),
  });

  if (!isCurrentRequest()) return;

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
    if (!pendingText || !isCurrentRequest()) return;
    const now = Date.now();
    if (force || !hasRenderedAssistant || now - lastFlush >= 60) {
      const chunkToApply = pendingText;
      pendingText = '';
      hasRenderedAssistant = true;
      lastFlush = now;
      onTextChunk(chunkToApply);
    }
  };

  const processEvents = (events: Array<Record<string, unknown>>) => {
    for (const parsed of events) {
      if (!isCurrentRequest()) return;

      if (parsed.type === 'meta' && parsed.stockData && typeof parsed.stockData === 'object') {
        const incoming = parsed.stockData as StockQuoteData;
        if (shouldAcceptMetaStockData(context, incoming, ticker)) {
          onMetaStockData(incoming);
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
        onErrorEvent(errMsg);
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (!isCurrentRequest()) {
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
}
