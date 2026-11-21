import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryStockData } from '@/lib/maxlong-client';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get('ticker');

  if (!ticker) {
    return NextResponse.json(
      { ok: false, message: 'Parameter ticker diperlukan.' },
      { status: 400 }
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
  } catch (error: any) {
    console.error('Market data error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: error.message || 'Gagal mengambil data pasar saham.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  }
}
