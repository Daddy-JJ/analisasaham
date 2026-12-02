import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryBroksum } from '@/lib/maxlong-client';
import { enforceTieredApiRateLimit } from '@/lib/api-rate-limit';
import { parseCacheBypassQuery } from '@/lib/market-freshness';
import { isValidIdxTickerInput, NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsedQuery = parseCacheBypassQuery(searchParams, ['ticker', 'refresh'], ['refresh']);
  const forceRefresh = parsedQuery.ok && parsedQuery.bypass;

  const limited = enforceTieredApiRateLimit(request, {
    totalScope: 'broksum-live',
    totalLimit: 60,
    bypassScope: 'broksum-live-refresh',
    bypassLimit: 15,
    windowMs: 60_000,
    isBypass: forceRefresh,
  });
  if (limited) return limited;

  if (!parsedQuery.ok) {
    return NextResponse.json(
      { ok: false, message: parsedQuery.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const ticker = searchParams.get('ticker');
  if (!ticker || !isValidIdxTickerInput(ticker)) {
    return NextResponse.json(
      { ok: false, message: 'Parameter kode saham tidak valid (contoh: ?ticker=BBCA).' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const result = await fetchPrimaryBroksum(ticker);

    return NextResponse.json(
      {
        ok: true,
        source: result.source,
        ticker: result.data.ticker,
        data: result.data,
        broksumText: result.broksumText,
      },
      {
        headers: forceRefresh
          ? NO_STORE_HEADERS
          : {
              'Cache-Control': 'public, max-age=0, s-maxage=120, must-revalidate',
            },
      }
    );
  } catch (error: unknown) {
    console.error('Error in /api/broksum/live:', error);
    return NextResponse.json(
      { ok: false, message: toSafePublicErrorMessage(error, 'Gagal mengambil data live broker summary.') },
      {
        status: 500,
        headers: NO_STORE_HEADERS,
      }
    );
  }
}
