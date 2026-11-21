import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryBroksum } from '@/lib/maxlong-client';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ticker = request.nextUrl.searchParams.get('ticker');
  if (!ticker || typeof ticker !== 'string') {
    return NextResponse.json(
      { ok: false, message: 'Parameter ticker diperlukan (contoh: ?ticker=BBCA).' },
      { status: 400 }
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
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, message: error.message || 'Gagal mengambil data live broker summary.' },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  }
}
