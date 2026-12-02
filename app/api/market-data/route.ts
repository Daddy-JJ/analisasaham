import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryStockData } from '@/lib/maxlong-client';
import { enforceApiRateLimit } from '@/lib/api-rate-limit';
import { isValidIdxTickerInput, NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const limited = enforceApiRateLimit(request, 'market-data', 60, 60_000);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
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
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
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
