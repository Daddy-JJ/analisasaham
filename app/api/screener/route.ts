import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryScreener } from '@/lib/maxlong-client';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const force = searchParams.get('force') === 'true';

    const { result, source } = await fetchPrimaryScreener(force);

    return NextResponse.json(
      {
        ok: true,
        source,
        data: result,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error: any) {
    console.error('Screener error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: error.message || 'Gagal menjalankan screening saham.',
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
