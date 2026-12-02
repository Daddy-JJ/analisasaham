import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryScreener } from '@/lib/maxlong-client';
import { enforceTieredApiRateLimit } from '@/lib/api-rate-limit';
import { parseCacheBypassQuery } from '@/lib/market-freshness';
import { NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const parsedQuery = parseCacheBypassQuery(searchParams, ['force', 'refresh'], ['force', 'refresh']);
  const force = parsedQuery.ok && parsedQuery.bypass;

  const limited = enforceTieredApiRateLimit(request, {
    totalScope: 'screener',
    totalLimit: 30,
    bypassScope: 'screener-force',
    bypassLimit: 10,
    windowMs: 60_000,
    isBypass: force,
  });
  if (limited) return limited;

  if (!parsedQuery.ok) {
    return NextResponse.json(
      { ok: false, message: parsedQuery.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { result, source } = await fetchPrimaryScreener(force);

    return NextResponse.json(
      {
        ok: true,
        source,
        data: result,
      },
      {
        headers: force
          ? NO_STORE_HEADERS
          : {
              'Cache-Control': 'public, max-age=0, s-maxage=180, must-revalidate',
            },
      }
    );
  } catch (error: unknown) {
    console.error('Screener error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: toSafePublicErrorMessage(error, 'Gagal menjalankan screening saham.'),
      },
      {
        status: 500,
        headers: NO_STORE_HEADERS,
      }
    );
  }
}
