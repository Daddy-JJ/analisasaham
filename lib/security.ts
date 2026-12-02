/**
 * Shared boundary validation, rate-limiting, OCR media guards, and error sanitization helpers.
 * Uses pure standard TypeScript so server routes, client UI, and node:test suites can share it safely.
 */

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
} as const;

export const ALLOWED_OCR_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_OCR_BASE64_BYTES = 5 * 1024 * 1024;
export const MAX_CHAT_PROMPT_CHARS = 4000;
export const MAX_CHAT_BROKSUM_CHARS = 20000;
export const MAX_CHAT_HISTORY_TURNS = 12;
export const MAX_CHAT_HISTORY_TURN_CHARS = 8000;

const VALID_IDX_TICKER_RE =
  /^(?:\^[A-Z0-9]{2,10}|[A-Z0-9]{4}(?:-[A-Z0-9]{1,3})?(?:\.JK)?|IHSG|JKSE|COMPOSITE)$/;

const VALID_PATH_SEGMENT_RE = /^[A-Z0-9_-]{1,12}$/;

/**
 * Strips non-ticker characters from user input for safe display & symbol normalization.
 */
export function sanitizeTickerInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9.^_-]/g, '')
    .slice(0, 12);
}

/**
 * Validates that a ticker parameter conforms to IDX ticker or supported index aliases without path/query characters.
 */
export function isValidIdxTickerInput(ticker: unknown): boolean {
  if (typeof ticker !== 'string') return false;
  const clean = ticker.trim().toUpperCase();
  return clean.length > 0 && clean.length <= 16 && VALID_IDX_TICKER_RE.test(clean);
}

/**
 * Validates a normalized single path-segment ticker before interpolating into upstream URLs.
 */
export function isSafeTickerPathSegment(segment: string): boolean {
  return VALID_PATH_SEGMENT_RE.test(segment);
}

export interface ParsedOcrImage {
  ok: true;
  mimeType: string;
  base64Data: string;
}

export interface InvalidOcrImage {
  ok: false;
  message: string;
}

/**
 * Validates and extracts base64 raster image data for OCR (PNG, JPEG, WebP only; rejects SVG/HTML/oversized payloads).
 */
export function parseAndValidateOcrImage(
  image: unknown,
  maxLength = MAX_OCR_BASE64_BYTES
): ParsedOcrImage | InvalidOcrImage {
  if (typeof image !== 'string' || !image.trim()) {
    return { ok: false, message: 'Data gambar (base64) tidak ditemukan.' };
  }

  let mimeType = 'image/png';
  let base64Data = image.trim();

  if (base64Data.startsWith('data:')) {
    const match = base64Data.match(/^data:([^;,\s]+);base64,([A-Za-z0-9+/=\r\n]+)$/);
    if (!match) {
      return {
        ok: false,
        message: 'Format data URL gambar tidak valid. Gunakan PNG, JPG, atau WebP.',
      };
    }
    mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    base64Data = match[2].replace(/[\r\n]/g, '');
  } else if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64Data)) {
    return { ok: false, message: 'Data gambar base64 tidak valid.' };
  } else {
    base64Data = base64Data.replace(/[\r\n]/g, '');
  }

  if (!ALLOWED_OCR_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      message: 'Tipe gambar tidak didukung. Gunakan PNG, JPG/JPEG, atau WebP.',
    };
  }

  if (base64Data.length > maxLength) {
    return {
      ok: false,
      message: 'Ukuran file screenshot terlalu besar (maksimal 5MB).',
    };
  }

  return { ok: true, mimeType, base64Data };
}

/**
 * Extracts best-effort client IP from request headers for per-IP rate limiting.
 */
export function getClientIp(headers: Pick<Headers, 'get'>): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();
const MAX_RATE_LIMIT_KEYS = 2000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Bounded fixed-window in-memory rate limiter for API route protection.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  if (rateLimitStore.size >= MAX_RATE_LIMIT_KEYS) {
    for (const [entryKey, bucket] of rateLimitStore.entries()) {
      if (now >= bucket.resetAt) {
        rateLimitStore.delete(entryKey);
      }
    }
    if (rateLimitStore.size >= MAX_RATE_LIMIT_KEYS) {
      const oldestKey = rateLimitStore.keys().next().value;
      if (oldestKey) rateLimitStore.delete(oldestKey);
    }
  }

  const existing = rateLimitStore.get(key);
  if (!existing || now >= existing.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Clears rate-limit buckets (for isolated unit testing).
 */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

/**
 * Combines an optional caller AbortSignal with an upstream timeout signal.
 */
export function combineAbortSignals(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!parentSignal) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([parentSignal, timeoutSignal]);
  }
  return parentSignal;
}

/**
 * Maps internal exceptions to safe public messages without leaking env var names, keys, or upstream internals.
 */
export function toSafePublicErrorMessage(err: unknown, fallbackMessage: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('abort')) {
    return 'Permintaan dibatalkan.';
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'Permintaan ke server melebihi batas waktu. Silakan coba lagi.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Kuota atau batas kecepatan layanan sedang penuh. Silakan coba beberapa saat lagi.';
  }
  if (
    lower.includes('gemini_api_key') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return 'Layanan analisa AI sedang tidak tersedia. Periksa konfigurasi server.';
  }

  return fallbackMessage;
}
