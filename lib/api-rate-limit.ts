import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, NO_STORE_HEADERS } from '@/lib/security';

/**
 * Applies per-IP fixed-window rate limiting and returns a 429 NextResponse when exceeded, or null when allowed.
 */
export function enforceApiRateLimit(
  request: NextRequest,
  scope: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const ip = getClientIp(request.headers);
  const result = checkRateLimit(`${scope}:${ip}`, limit, windowMs);
  if (result.allowed) {
    return null;
  }

  return NextResponse.json(
    {
      ok: false,
      message: 'Terlalu banyak permintaan. Silakan tunggu beberapa saat dan coba lagi.',
    },
    {
      status: 429,
      headers: {
        ...NO_STORE_HEADERS,
        'Retry-After': String(result.retryAfterSeconds),
      },
    }
  );
}

/**
 * Enforces a shared per-IP ceiling alongside a stricter bypass sub-limit so normal and ?refresh=true quotas cannot stack.
 */
export function enforceTieredApiRateLimit(
  request: NextRequest,
  opts: {
    totalScope: string;
    totalLimit: number;
    bypassScope: string;
    bypassLimit: number;
    windowMs: number;
    isBypass: boolean;
  }
): NextResponse | null {
  if (opts.isBypass) {
    const bypassLimited = enforceApiRateLimit(
      request,
      opts.bypassScope,
      opts.bypassLimit,
      opts.windowMs
    );
    if (bypassLimited) return bypassLimited;
  }
  return enforceApiRateLimit(request, opts.totalScope, opts.totalLimit, opts.windowMs);
}
