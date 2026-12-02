import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryBroksum } from '@/lib/maxlong-client';
import { enforceApiRateLimit } from '@/lib/api-rate-limit';
import { isValidIdxTickerInput, NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const limited = enforceApiRateLimit(request, 'broksum-live', 60, 60_000);
  if (limited) return limited;

  const ticker = request.nextUrl.searchParams.get('ticker');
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
        headers: {
          'Cache-Control': 'public, s-maxage=180, stale-while-revalidate=600',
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
