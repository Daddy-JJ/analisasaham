import { getValidAccessToken } from './maxlong-auth';
import {
  type StockQuoteData,
  fetchStockData,
  calculateSMA,
  calculateRSI,
} from './yahoo-finance';
import {
  type IdxBandarmologyData,
  type IdxBrokerRecord,
  formatIdxBroksumToText,
  fetchIdxTickerData,
  fetchLiveMaxlongScreener,
} from './idx-terminal';
import { KOMPAS_100_UNIVERSE } from './kompas100';
import {
  type ScreenerItem,
  type ScreenerResult,
  normalizeScreenerRecord,
  runKompas100Screener,
} from './screener-engine';

const MAXLONG_BASE_URL = process.env.MAXLONG_API_BASE_URL || 'https://eod.maxlong.my.id';

/**
 * Normalizes ticker symbols for Maxlong API:
 * - IHSG, ^JKSE, COMPOSITE -> IHSG
 * - BBCA.JK -> BBCA
 */
export function normalizeTickerForMaxlong(tickerInput: string): string {
  const clean = (tickerInput || '').trim().toUpperCase();
  if (clean === '^JKSE' || clean === 'JKSE' || clean === 'IHSG' || clean === 'COMPOSITE') {
    return 'IHSG';
  }
  return clean.replace(/\.JK$/i, '').replace(/^\^/, '');
}

export interface MaxlongApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

/**
 * Universal fetcher for Maxlong API with automatic Bearer token injection & refresh
 */
export async function fetchMaxlong<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<MaxlongApiResponse<T>> {
  const token = await getValidAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Token Maxlong belum terhubung. Silakan lakukan otorisasi di menu koneksi.',
    };
  }

  const url = endpoint.startsWith('http') ? endpoint : `${MAXLONG_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  try {
    const res = await fetch(url, {
      ...options,
      cache: options.cache ?? 'no-store',
      signal: options.signal ?? AbortSignal.timeout(5000),
      headers,
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        ok: false,
        status: res.status,
        error: `Maxlong HTTP ${res.status}: ${errText.slice(0, 250)}`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as T;
      return { ok: true, status: res.status, data };
    } else {
      const text = (await res.text()) as unknown as T;
      return { ok: true, status: res.status, data: text };
    }
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err.message || 'Gagal menghubungi server Maxlong.',
    };
  }
}


/**
 * Fetch Broksum broker breakdown for a specific ticker
 */
export async function fetchBroksumTickerBrokers(ticker: string, startDate?: string, endDate?: string) {
  const normTicker = normalizeTickerForMaxlong(ticker);
  const params = new URLSearchParams({ ticker: normTicker });
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  return fetchMaxlong(`/api/broksum/ticker/brokers?${params.toString()}`);
}

/**
 * Fetch Bandarmology factors stack for a ticker
 */
export async function fetchBandarmologyFactors(ticker: string) {
  const normTicker = normalizeTickerForMaxlong(ticker);
  return fetchMaxlong(`/api/bandarmology/ticker/factors?ticker=${encodeURIComponent(normTicker)}`);
}


/**
 * Primary Market Data Fetcher:
 * 1. Tries official Maxlong EOD API first (with 5-second timeout).
 * 2. If unavailable or insufficient bars (< 20), falls back to Yahoo Finance.
 */
export async function fetchPrimaryStockData(tickerInput: string): Promise<StockQuoteData> {
  const normTicker = normalizeTickerForMaxlong(tickerInput);

  try {
    const res = await fetchMaxlong(`/api/eod/history?ticker=${encodeURIComponent(normTicker)}&format=json`, {
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok && res.data && Array.isArray(res.data.records) && res.data.records.length >= 20) {
      const records = res.data.records;
      interface EodBar {
        date: string;
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
      }

      const validBars: EodBar[] = records
        .map((r: any): EodBar => ({
          date: String(r.date || ''),
          open: Number(r.open || 0),
          high: Number(r.high || 0),
          low: Number(r.low || 0),
          close: Number(r.close || 0),
          volume: Number(r.volume || 0),
        }))
        .filter((b: EodBar) => b.close > 0 && b.date.length > 0);

      if (validBars.length >= 20) {
        const validCloses = validBars.map((b: EodBar) => b.close);
        const validVolumes = validBars.map((b: EodBar) => b.volume);
        const latestBar = validBars[validBars.length - 1];
        const prevBar = validBars.length > 1 ? validBars[validBars.length - 2] : latestBar;

        const latestRecord = records[records.length - 1];
        const currentPrice = latestBar.close;
        const prevClose = latestRecord.previousClose ?? prevBar.close;
        const change = latestRecord.change ?? Number((currentPrice - prevClose).toFixed(2));
        const changePercent =
          latestRecord.changePercent ??
          (prevClose !== 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0);

        const ma20 = calculateSMA(validCloses, 20);
        const ma50 = calculateSMA(validCloses, 50);
        const ma200 = calculateSMA(validCloses, 200);
        const rsi14 = calculateRSI(validCloses, 14);

        let volumeRatio: number | undefined;
        if (validVolumes.length >= 20) {
          const lastVol = validVolumes[validVolumes.length - 1];
          const avgVol20 = validVolumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
          if (avgVol20 > 0) {
            volumeRatio = Number((lastVol / avgVol20).toFixed(2));
          }
        }

        const csvRows = ['Date,Open,High,Low,Close,Volume'];
        for (const bar of validBars.slice(-90)) {
          csvRows.push(`${bar.date},${bar.open},${bar.high},${bar.low},${bar.close},${bar.volume}`);
        }

        const tickerClean = normTicker === 'IHSG' ? 'IHSG' : normTicker;
        const symbol = normTicker === 'IHSG' ? '^JKSE' : `${normTicker}.JK`;

        return {
          symbol,
          tickerClean,
          name: normTicker === 'IHSG' ? 'Indeks Harga Saham Gabungan' : `${tickerClean} Tbk`,
          price: Number(currentPrice.toFixed(2)),
          change: Number(change.toFixed(2)),
          changePercent: Number(changePercent.toFixed(2)),
          volume: latestBar.volume,
          open: latestBar.open,
          high: latestBar.high,
          low: latestBar.low,
          previousClose: Number(prevClose.toFixed(2)),
          fiftyTwoWeekHigh: Math.max(...validCloses.slice(-252)),
          fiftyTwoWeekLow: Math.min(...validCloses.slice(-252)),
          ma20,
          ma50,
          ma200,
          rsi14,
          volumeRatio,
          csvHistory: csvRows.join('\n'),
          latestDate: latestBar.date,
          dataSource: 'maxlong-official',
          bars: validBars.map((b) => ({
            time: b.date,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
            volume: b.volume,
          })),
        };
      }
    }
  } catch (err: any) {
    console.warn(`[Maxlong] EOD fallback triggered for ${tickerInput}:`, err.message);
  }

  // Fallback to Yahoo Finance
  return fetchStockData(tickerInput);
}

/**
 * Primary Broksum & Bandarmology Fetcher:
 * 1. Tries official Maxlong Bandarmology & Broker endpoints with 5s timeout.
 * 2. If unavailable, seamlessly falls back to public IDX Terminal.
 */
export async function fetchPrimaryBroksum(
  tickerInput: string
): Promise<{ data: IdxBandarmologyData; broksumText: string; source: string }> {
  const normTicker = normalizeTickerForMaxlong(tickerInput);

  try {
    const [factorsRes, brokersRes] = await Promise.all([
      fetchMaxlong(`/api/bandarmology/ticker/factors?ticker=${encodeURIComponent(normTicker)}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetchBroksumTickerBrokers(normTicker).catch(() => ({ ok: false, data: null })),
    ]);

    if (factorsRes.ok && factorsRes.data?.latest) {
      const f = factorsRes.data.latest;
      const brokersList: any[] =
        brokersRes && brokersRes.ok && Array.isArray((brokersRes.data as any)?.records)
          ? (brokersRes.data as any).records
          : [];

      // Map top buyers: prefer f.topNetBuyers or top positive netValue brokers
      const topBuyers: IdxBrokerRecord[] =
        Array.isArray(f.topNetBuyers) && f.topNetBuyers.length > 0
          ? f.topNetBuyers.map((b: any) => ({
              code: b.code || '',
              name: b.name || b.code || '',
              avgPrice: Math.round(b.buyAvgPrice || 0),
              value: Number(b.buyValue || 0),
              volumeLot: Number(b.buyVolume || 0),
              netValue: Number(b.netValue || 0),
              netLot: Number(b.netVolume || 0),
              isForeign:
                Array.isArray(b.investorGroups) &&
                (b.investorGroups.includes('FOREIGN') || b.investorGroups.includes('ASING')),
              status: 'ACCUMULATION',
            }))
          : brokersList
              .filter((b: any) => Number(b.netValue || 0) > 0)
              .sort((a: any, b: any) => Number(b.netValue || 0) - Number(a.netValue || 0))
              .slice(0, 5)
              .map((b: any) => ({
                code: b.code || '',
                name: b.name || b.code || '',
                avgPrice: Math.round(b.buyAvgPrice || 0),
                value: Number(b.buyValue || 0),
                volumeLot: Number(b.buyVolume || 0),
                netValue: Number(b.netValue || 0),
                netLot: Number(b.netVolume || 0),
                isForeign:
                  Array.isArray(b.investorGroups) &&
                  (b.investorGroups.includes('FOREIGN') || b.investorGroups.includes('ASING')),
                status: b.status || 'ACCUMULATION',
              }));

      // Map top sellers: prefer f.topNetSellers or top negative netValue brokers
      const topSellers: IdxBrokerRecord[] =
        Array.isArray(f.topNetSellers) && f.topNetSellers.length > 0
          ? f.topNetSellers.map((s: any) => ({
              code: s.code || '',
              name: s.name || s.code || '',
              avgPrice: Math.round(s.sellAvgPrice || 0),
              value: Number(s.sellValue || 0),
              volumeLot: Number(s.sellVolume || 0),
              netValue: Number(s.netValue || 0),
              netLot: Number(s.netVolume || 0),
              isForeign:
                Array.isArray(s.investorGroups) &&
                (s.investorGroups.includes('FOREIGN') || s.investorGroups.includes('ASING')),
              status: 'DISTRIBUTION',
            }))
          : brokersList
              .filter((b: any) => Number(b.netValue || 0) < 0)
              .sort((a: any, b: any) => Number(a.netValue || 0) - Number(b.netValue || 0))
              .slice(0, 5)
              .map((s: any) => ({
                code: s.code || '',
                name: s.name || s.code || '',
                avgPrice: Math.round(s.sellAvgPrice || 0),
                value: Number(s.sellValue || 0),
                volumeLot: Number(s.sellVolume || 0),
                netValue: Number(s.netValue || 0),
                netLot: Number(s.netVolume || 0),
                isForeign:
                  Array.isArray(s.investorGroups) &&
                  (s.investorGroups.includes('FOREIGN') || s.investorGroups.includes('ASING')),
                status: s.status || 'DISTRIBUTION',
              }));

      const bandarSide =
        (f.bandarSide as any) ||
        (f.bandarValue > 0 ? 'ACCUMULATION' : f.bandarValue < 0 ? 'DISTRIBUTION' : 'NEUTRAL');

      const data: IdxBandarmologyData = {
        ticker: normTicker,
        date: f.date || new Date().toISOString().slice(0, 10),
        bandarSide,
        bandarValue: Number(f.bandarValue || 0),
        brokerConcentrationPct: Number(f.brokerConcentrationPct || 0),
        foreignBuyValue: Number(f.foreignBuyValue || 0),
        foreignSellValue: Number(f.foreignSellValue || 0),
        netForeignValue: Number(f.netForeignValue || 0),
        foreignStreakSide: f.netForeignStreakSide || 'NEUTRAL',
        foreignStreakLength: Number(f.netForeignStreakLength || 0),
        topBuyers,
        topSellers,
        volume: {
          latest: Number(f.totalValue || 0),
          avg20d: Number(f.foreignFlowMa20 || 0),
          ratio: 1,
          signal: 'NORMAL',
        },
      };

      const broksumText = formatIdxBroksumToText(data);
      return {
        data,
        broksumText,
        source: 'maxlong-official',
      };
    }
  } catch (err: any) {
    console.warn(`[Maxlong] Broksum fallback triggered for ${tickerInput}:`, err.message);
  }

  // Fallback to IDX Terminal
  const fbData = await fetchIdxTickerData(tickerInput);
  if (!fbData) {
    throw new Error(`Data Broker Summary / Bandarmologi untuk ${tickerInput.toUpperCase()} tidak ditemukan.`);
  }
  return {
    data: fbData,
    broksumText: formatIdxBroksumToText(fbData),
    source: 'idx-terminal-fallback',
  };
}

const inFlightScreener = new Map<'normal' | 'force', Promise<{ result: ScreenerResult; source: string }>>();

/**
 * Primary Stock Screener (with in-flight singleflight coalescing to prevent upstream storms):
 * 1. Tries official Maxlong Screener API (/api/screener/max?limit=1000) with full buy grid & precomputed indicators.
 * 2. If unavailable, falls back to public IDX Terminal screener.
 * 3. If that also fails, falls back to local Kompas 100 Screener Engine.
 */
export async function fetchPrimaryScreener(force?: boolean): Promise<{ result: ScreenerResult; source: string }> {
  const key = force ? 'force' : 'normal';
  const existing = inFlightScreener.get(key);
  if (existing) {
    return existing;
  }

  const task = runPrimaryScreenerFetch(force).finally(() => {
    inFlightScreener.delete(key);
  });
  inFlightScreener.set(key, task);
  return task;
}

async function runPrimaryScreenerFetch(force?: boolean): Promise<{ result: ScreenerResult; source: string }> {
  try {
    const res = await fetchMaxlong('/api/screener/max?limit=1000', {
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok && res.data && Array.isArray(res.data.records) && res.data.records.length > 0) {
      const records = res.data.records;
      const kompasMap = new Map(KOMPAS_100_UNIVERSE.map((k) => [k.ticker, k]));
      const targetSignalSet = new Set(['G ACC', 'BETA BREAKOUT', 'SMART GAMMA']);

      const targetActiveItems: ScreenerItem[] = [];

      for (const r of records) {
        const item = normalizeScreenerRecord(r, kompasMap);
        if (item) {
          targetActiveItems.push(item);
        }
      }

      if (targetActiveItems.length > 0) {
        return {
          source: 'maxlong-official',
          result: {
            scanDate: res.data.snapshotDate || res.data.latestEodDate || new Date().toISOString().slice(0, 10),
            totalScreened: res.data.totalRecords || records.length,
            totalSignals: targetActiveItems.length,
            signals: targetActiveItems,
            isCached: false,
            cachedAt: new Date().toISOString(),
          },
        };
      }
    }
  } catch (err: any) {
    console.warn('[Maxlong] Official screener failed or timed out, trying fallback:', err.message);
  }

  // Fallback 1: IDX Terminal Screener
  try {
    const liveResult = await fetchLiveMaxlongScreener();
    if (liveResult && liveResult.signals.length > 0) {
      return {
        source: 'maxlong-live-fallback',
        result: liveResult,
      };
    }
  } catch (err: any) {
    console.warn('[Maxlong] Fallback 1 (IDX Terminal) failed:', err.message);
  }

  // Fallback 2: Local Kompas 100 Engine
  const localResult = await runKompas100Screener(force);
  return {
    source: 'local-kompas100-fallback',
    result: localResult,
  };
}
