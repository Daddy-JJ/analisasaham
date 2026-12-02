import { NextRequest, NextResponse } from 'next/server';
import { fetchPrimaryScreener } from '@/lib/maxlong-client';
import { enforceApiRateLimit } from '@/lib/api-rate-limit';
import { NO_STORE_HEADERS, toSafePublicErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === 'true';

  const limited = enforceApiRateLimit(
    request,
    force ? 'screener-force' : 'screener',
    force ? 10 : 30,
    60_000
  );
  if (limited) return limited;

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
              'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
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
