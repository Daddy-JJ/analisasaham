import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryStockData } from '@/lib/maxlong-client';
import { enforceTieredApiRateLimit } from '@/lib/api-rate-limit';
import { parseCacheBypassQuery } from '@/lib/market-freshness';
import { isValidIdxTickerInput, NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const parsedQuery = parseCacheBypassQuery(searchParams, ['ticker', 'refresh'], ['refresh']);
  const forceRefresh = parsedQuery.ok && parsedQuery.bypass;

  const limited = enforceTieredApiRateLimit(request, {
    totalScope: 'market-data',
    totalLimit: 60,
    bypassScope: 'market-data-refresh',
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
    const data = await fetchPrimaryStockData(ticker);
    return NextResponse.json(
      {
        ok: true,
        source: data.dataSource || 'maxlong-official',
        data,
      },
      {
        headers: forceRefresh
          ? NO_STORE_HEADERS
          : {
              'Cache-Control': 'public, max-age=0, s-maxage=60, must-revalidate',
            },
      }
    );
  } catch (error: unknown) {
    console.error('Market data error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: toSafePublicErrorMessage(error, 'Gagal mengambil data pasar saham.'),
      },
      {
        status: 500,
        headers: NO_STORE_HEADERS,
      }
    );
  }
}
