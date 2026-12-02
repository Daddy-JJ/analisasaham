export type ChatMode = 'ticker' | 'screener' | 'general';

export type ChatSessionContext =
  | { mode: 'ticker'; ticker: string }
  | { mode: 'screener'; label: string; tickers: string[] }
  | { mode: 'general'; label: string };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface RawHistoryItem {
  role?: string;
  content?: unknown;
}

export interface GeminiHistoryContent {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export interface ResolveChatTargetInput {
  mode?: ChatMode;
  ticker?: string | null;
  prompt: string;
  broksumText?: string | null;
}

export interface ChatTargetResolution {
  mode: ChatMode;
  resolvedTicker: string | null;
  allowBroksum: boolean;
  effectiveBroksumText: string;
  shouldFetchMarketData: boolean;
  shouldIsolateHistory: boolean;
}

const NON_TICKER_WORDS = new Set([
  'FASE', 'STEP', 'AUTO', 'DARI', 'PADA', 'AKAN', 'BISA', 'YANG', 'IKUT', 'BUAT',
  'USER', 'APSS', 'CHAT', 'DATA', 'VIEW', 'CEK', 'RISK', 'STOP', 'LOSS', 'HOLD',
  'SELL', 'WAVE', 'PLAN', 'ZONE', 'FLOW', 'TAPE', 'BOOK', 'RVOL', 'VWAP', 'MACD',
  'BAND', 'TIME', 'WEEK', 'DAYS', 'DATE', 'RATE', 'HIGH', 'OPEN', 'PREV', 'LAST',
  'CASH', 'BULL', 'BEAR', 'LONG', 'NEXT', 'GAIN', 'BEST', 'GOOD', 'FREE', 'LIVE',
  'AREA', 'GOLD', 'BASE', 'CORE', 'EXIT', 'WAIT', 'FAST', 'SLOW', 'REAL', 'TRUE',
  'PURE', 'FULL', 'ZERO', 'LINE', 'SAAT', 'JIKA', 'MAKA', 'KALI', 'LALU', 'LAIN',
  'MENU', 'RATA', 'CARA', 'POIN', 'HARI', 'KODE', 'NAIK', 'ARAH', 'DANA', 'BELI',
  'JUAL', 'LAGI', 'DONG', 'COBA', 'MANA', 'SAMA', 'ATAS', 'BARU', 'LAMA', 'KUAT',
  'AMAN', 'RUGI', 'LABA', 'GACC', 'BETA', 'INFO', 'NOTE', 'LIST', 'MODE', 'TYPE',
  'CODE', 'NAME', 'TEXT', 'OVER', 'NEAR', 'FROM', 'WITH', 'THIS', 'THAT', 'WHAT',
  'WHEN', 'MORE', 'MOST', 'ONLY', 'JUST', 'LIKE', 'THAN', 'THEN', 'EACH', 'SOME',
  'SUCH', 'MAKE', 'TAKE', 'GIVE', 'SHOW', 'FIND', 'TELL', 'LOOK', 'HAKA', 'HAKI',
  'ASKS', 'BIDS', 'LOTS', 'TOP1', 'TOP3', 'TOP5', 'TAPI', 'ATAU', 'BAGI', 'BUKA',
  'CARI', 'DULU', 'EFEK', 'GUNA', 'INDO', 'JADI', 'KATA', 'MAJU', 'PULA', 'SAJA',
  'SATU', 'SEGI', 'SIAP', 'SINI', 'SITU', 'TIGA', 'TUJU', 'IHSG', 'JKSE',
]);

/**
 * Formats an active ChatSessionContext into a concise header label for the UI.
 */
export function formatChatContextLabel(ctx: ChatSessionContext): string {
  if (ctx.mode === 'ticker') {
    return ctx.ticker;
  }
  if (ctx.mode === 'screener') {
    return ctx.tickers.length > 0 ? `${ctx.label} (${ctx.tickers.join(', ')})` : ctx.label;
  }
  return ctx.label;
}

/**
 * Normalizes ticker symbols for cross-component comparison (e.g., ^JKSE <-> IHSG, BBCA.JK -> BBCA).
 */
export function normalizeComparableTicker(ticker: string | null | undefined): string {
  const clean = (ticker || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean === '^JKSE' || clean === 'JKSE' || clean === 'IHSG' || clean === 'COMPOSITE') {
    return 'IHSG';
  }
  return clean.replace(/\.JK$/i, '').replace(/^\^/, '');
}

/**
 * Returns true when single-stock Bandarmology & Broker Summary telemetry should be shown.
 */
export function shouldShowBandarmologyForTicker(ticker: string | null | undefined): boolean {
  return normalizeComparableTicker(ticker) !== 'IHSG';
}

/**
 * Detects a single IDX ticker from free-form prompt text; returns null for multi-ticker screener prompts or non-ticker words.
 */
export function detectTicker(text: string): string | null {
  if (!text || typeof text !== 'string') return null;

  if (/\b(screening harian|radar saham bei|screener max)\b/i.test(text)) {
    return null;
  }

  const matches = Array.from(text.matchAll(/\b([A-Za-z]{4})(?:\.jk)?\b/gi));
  const candidates: string[] = [];
  for (const m of matches) {
    const candidate = m[1].toUpperCase();
    if (!NON_TICKER_WORDS.has(candidate) && !candidates.includes(candidate)) {
      candidates.push(candidate);
    }
  }

  if (candidates.length > 1) {
    return null;
  }
  if (candidates.length === 1) {
    return candidates[0];
  }
  if (/\b(ihsg|\^jkse|composite)\b/i.test(text)) {
    return '^JKSE';
  }
  return null;
}

/**
 * Resolves effective ticker, market-data permission, broksum access, and history isolation for a chat request.
 */
export function resolveChatTarget(input: ResolveChatTargetInput): ChatTargetResolution {
  const mode: ChatMode =
    input.mode === 'screener' || input.mode === 'general' ? input.mode : 'ticker';

  if (mode !== 'ticker') {
    return {
      mode,
      resolvedTicker: null,
      allowBroksum: false,
      effectiveBroksumText: '',
      shouldFetchMarketData: false,
      shouldIsolateHistory: true,
    };
  }

  const explicitTicker = typeof input.ticker === 'string' ? input.ticker.trim().toUpperCase() : '';
  const resolvedTicker = explicitTicker || detectTicker(input.prompt);
  const allowBroksum = Boolean(resolvedTicker);

  return {
    mode: 'ticker',
    resolvedTicker,
    allowBroksum,
    effectiveBroksumText: allowBroksum && typeof input.broksumText === 'string' ? input.broksumText : '',
    shouldFetchMarketData: Boolean(resolvedTicker),
    shouldIsolateHistory: false,
  };
}

/**
 * Sanitizes chat history immutably: drops empty parts, strips leading model turns, and merges consecutive same-role turns.
 */
export function sanitizeChatHistory(history: ReadonlyArray<RawHistoryItem>): GeminiHistoryContent[] {
  if (!Array.isArray(history)) return [];

  const normalized = history
    .filter((item): item is { role?: string; content: string } =>
      typeof item?.content === 'string' && item.content.trim().length > 0
    )
    .map((item) => ({
      role: (item.role === 'assistant' || item.role === 'model' ? 'model' : 'user') as 'user' | 'model',
      text: item.content.trim(),
    }));

  const firstUserIdx = normalized.findIndex((item) => item.role === 'user');
  if (firstUserIdx === -1) return [];

  const merged: GeminiHistoryContent[] = [];
  for (const turn of normalized.slice(firstUserIdx)) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      merged[merged.length - 1] = {
        role: prev.role,
        parts: [{ text: `${prev.parts[0].text}\n\n${turn.text}` }],
      };
    } else {
      merged.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  }

  return merged;
}

/**
 * Parses buffered SSE text into JSON data events, optionally flushing any trailing line without a newline.
 */
export function parseSseChunkLines(
  buffer: string,
  chunkText: string,
  flush = false
): { events: Array<Record<string, unknown>>; remainingBuffer: string } {
  const combined = buffer + chunkText;
  const lines = combined.split(/\r?\n/);
  const remainingBuffer = flush ? '' : (lines.pop() ?? '');
  const events: Array<Record<string, unknown>> = [];

  for (const line of lines) {
    if (!line.startsWith('data: ')) continue;
    const rawData = line.slice(6).trim();
    if (!rawData || rawData === '{}') continue;
    try {
      const parsed = JSON.parse(rawData);
      if (parsed && typeof parsed === 'object') {
        events.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Skip incomplete or malformed JSON lines
    }
  }

  return { events, remainingBuffer };
}

/**
 * Immutably applies a parsed SSE text or error event, lazily creating the assistant message only on visible content.
 */
export function applySseEventToMessages(
  messages: ReadonlyArray<ChatMessage>,
  assistantMessageId: string,
  event: { type?: string; content?: string; message?: string }
): ChatMessage[] {
  if (event.type === 'text') {
    if (typeof event.content !== 'string' || event.content.length === 0) {
      return [...messages];
    }
    const idx = messages.findIndex((m) => m.id === assistantMessageId);
    if (idx === -1) {
      return [...messages, { id: assistantMessageId, role: 'assistant', content: event.content }];
    }
    return messages.map((msg, i) =>
      i === idx ? { ...msg, content: msg.content + event.content } : msg
    );
  }

  if (event.type === 'error') {
    const errText = `> ⚠️ **Error:** ${event.message || 'Stream generation failed.'}`;
    const idx = messages.findIndex((m) => m.id === assistantMessageId);
    if (idx === -1) {
      return [...messages, { id: assistantMessageId, role: 'assistant', content: errText }];
    }
    return messages.map((msg, i) =>
      i === idx
        ? { ...msg, content: msg.content.trim().length > 0 ? `${msg.content}\n\n${errText}` : errText }
        : msg
    );
  }

  return [...messages];
}

/**
 * Removes an assistant message placeholder only if it contains no non-whitespace content.
 */
export function cleanupAbortedAssistantMessage(
  messages: ReadonlyArray<ChatMessage>,
  assistantMessageId: string
): ChatMessage[] {
  return messages.filter(
    (msg) => !(msg.id === assistantMessageId && msg.role === 'assistant' && msg.content.trim().length === 0)
  );
}

/**
 * Guards against applying stale or cross-mode meta stockData snapshots to UI state.
 */
export function shouldAcceptMetaStockData(
  context: ChatSessionContext,
  incomingStockData: { tickerClean?: string; symbol?: string } | null | undefined,
  requestTicker?: string | null
): boolean {
  if (context.mode !== 'ticker' || !incomingStockData) {
    return false;
  }

  const activeNorm = normalizeComparableTicker(context.ticker);
  if (!activeNorm) return false;

  if (requestTicker) {
    const reqNorm = normalizeComparableTicker(requestTicker);
    if (reqNorm && reqNorm !== activeNorm) return false;
  }

  const incomingNorm = normalizeComparableTicker(
    incomingStockData.tickerClean || incomingStockData.symbol
  );
  return Boolean(incomingNorm) && incomingNorm === activeNorm;
}
