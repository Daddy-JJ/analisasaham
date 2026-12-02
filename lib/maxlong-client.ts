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
  fetchIdxChartBarsFallback,
  fetchLiveMaxlongScreener,
} from './idx-terminal';
import { KOMPAS_100_UNIVERSE } from './kompas100';
import {
  type ScreenerItem,
  type ScreenerResult,
  normalizeScreenerRecord,
  runKompas100Screener,
} from './screener-engine';
import { computeVolumeStatsFromBars, type EodVolumeStats } from './market-freshness';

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


interface RawEodBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function buildStockQuoteFromBars(
  normTicker: string,
  validBars: RawEodBar[],
  opts: {
    dataSource: string;
    previousClose?: number;
    change?: number;
    changePercent?: number;
  }
): StockQuoteData {
  const validCloses = validBars.map((b) => b.close);
  const validVolumes = validBars.map((b) => b.volume);
  const latestBar = validBars[validBars.length - 1];
  const prevBar = validBars.length > 1 ? validBars[validBars.length - 2] : latestBar;

  const currentPrice = latestBar.close;
  const prevClose = opts.previousClose ?? prevBar.close;
  const change = opts.change ?? Number((currentPrice - prevClose).toFixed(2));
  const changePercent =
    opts.changePercent ?? (prevClose !== 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0);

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
    ma20: calculateSMA(validCloses, 20),
    ma50: calculateSMA(validCloses, 50),
    ma200: calculateSMA(validCloses, 200),
    rsi14: calculateRSI(validCloses, 14),
    volumeRatio,
    csvHistory: csvRows.join('\n'),
    latestDate: latestBar.date,
    dataSource: opts.dataSource,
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

/**
 * Primary Market Data Fetcher (Strict priority: Maxlong Official -> Yahoo Finance -> IDX Terminal):
 * 1. Tries official Maxlong EOD API first (with 7-second timeout).
 * 2. Falls back to Yahoo Finance if unavailable or insufficient bars (< 20).
 * 3. Falls back to IDX Terminal chart_data if Yahoo Finance also fails.
 */
export async function fetchPrimaryStockData(tickerInput: string): Promise<StockQuoteData> {
  const normTicker = normalizeTickerForMaxlong(tickerInput);

  try {
    const res = await fetchMaxlong(`/api/eod/history?ticker=${encodeURIComponent(normTicker)}&format=json`, {
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok && res.data && Array.isArray(res.data.records) && res.data.records.length >= 20) {
      const records = res.data.records;
      const validBars: RawEodBar[] = records
        .map((r: any): RawEodBar => ({
          date: String(r.date || ''),
          open: Number(r.open || 0),
          high: Number(r.high || 0),
          low: Number(r.low || 0),
          close: Number(r.close || 0),
          volume: Number(r.volume || 0),
        }))
        .filter((b: RawEodBar) => b.close > 0 && b.date.length > 0);

      if (validBars.length >= 20) {
        const latestRecord = records[records.length - 1];
        return buildStockQuoteFromBars(normTicker, validBars, {
          dataSource: 'maxlong-official',
          previousClose: latestRecord.previousClose,
          change: latestRecord.change,
          changePercent: latestRecord.changePercent,
        });
      }
    }
  } catch (err: any) {
    console.warn(`[Maxlong] EOD fallback triggered for ${tickerInput}:`, err.message);
  }

  // Fallback 1: Yahoo Finance
  try {
    return await fetchStockData(tickerInput);
  } catch (yahooErr: any) {
    console.warn(`[Yahoo] Fallback 1 gagal untuk ${tickerInput}, mencoba IDX Terminal:`, yahooErr.message);
  }

  // Fallback 2: IDX Terminal technicals chart_data
  const idxFallback = await fetchIdxChartBarsFallback(tickerInput);
  if (idxFallback) {
    return buildStockQuoteFromBars(idxFallback.tickerClean, idxFallback.bars, {
      dataSource: 'idx-terminal-fallback',
      change: idxFallback.change,
      changePercent: idxFallback.changePercent,
    });
  }

  throw new Error(`Data pasar untuk ${tickerInput.toUpperCase()} tidak tersedia dari Maxlong, Yahoo Finance, maupun IDX Terminal.`);
}

function mapTopBrokers(
  preferredList: unknown,
  fallbackList: any[],
  side: 'ACCUMULATION' | 'DISTRIBUTION'
): IdxBrokerRecord[] {
  const isBuy = side === 'ACCUMULATION';
  const hasPreferred = Array.isArray(preferredList) && preferredList.length > 0;
  const sourceRows = hasPreferred
    ? preferredList
    : fallbackList
        .filter((b: any) => (isBuy ? Number(b.netValue || 0) > 0 : Number(b.netValue || 0) < 0))
        .sort((a: any, b: any) =>
          isBuy
            ? Number(b.netValue || 0) - Number(a.netValue || 0)
            : Number(a.netValue || 0) - Number(b.netValue || 0)
        )
        .slice(0, 5);

  return sourceRows.map((row: any) => ({
    code: row.code || '',
    name: row.name || row.code || '',
    avgPrice: Math.round((isBuy ? row.buyAvgPrice : row.sellAvgPrice) || 0),
    value: Number((isBuy ? row.buyValue : row.sellValue) || 0),
    volumeLot: Number((isBuy ? row.buyVolume : row.sellVolume) || 0),
    netValue: Number(row.netValue || 0),
    netLot: Number(row.netVolume || 0),
    isForeign:
      Array.isArray(row.investorGroups) &&
      (row.investorGroups.includes('FOREIGN') || row.investorGroups.includes('ASING')),
    status: (hasPreferred ? undefined : row.status) || side,
  }));
}

async function resolveBroksumVolumeStats(
  tickerInput: string,
  targetDate: string,
  eodRes: MaxlongApiResponse<any>
): Promise<EodVolumeStats> {
  const eodRecords = eodRes.ok && Array.isArray(eodRes.data?.records) ? eodRes.data.records : null;
  if (eodRecords) {
    const stats = computeVolumeStatsFromBars(eodRecords, targetDate);
    if (stats) return stats;
  }

  // Fallback 1: Yahoo Finance EOD bars
  try {
    const yhData = await fetchStockData(tickerInput);
    const yhStats = yhData.bars
      ? computeVolumeStatsFromBars(yhData.bars, targetDate)
      : null;
    if (yhStats) return yhStats;
    if (yhData.volume > 0) {
      return {
        latest: yhData.volume,
        avg20d: yhData.volume,
        ratio: yhData.volumeRatio ?? 1,
        signal: 'NORMAL',
      };
    }
  } catch {
    // Fall through cleanly to IDX Terminal
  }

  // Fallback 2: IDX Terminal technicals volume
  const idxData = await fetchIdxTickerData(tickerInput).catch(() => null);
  if (idxData && idxData.volume.latest > 0) {
    return {
      latest: idxData.volume.latest,
      avg20d: idxData.volume.avg20d,
      ratio: idxData.volume.ratio,
      signal: (idxData.volume.signal as EodVolumeStats['signal']) || 'NORMAL',
    };
  }

  return { latest: 0, avg20d: 0, ratio: 1, signal: 'NORMAL' };
}

/**
 * Primary Broksum & Bandarmology Fetcher:
 * 1. Tries official Maxlong Bandarmology, Broker, and EOD share-volume endpoints in parallel.
 * 2. If EOD share volume is absent, resolves share volume via Yahoo Finance -> IDX Terminal (never IDR totalValue).
 * 3. If official Maxlong Broksum is unavailable, falls back to IDX Terminal (enriching missing volume from Yahoo).
 */
export async function fetchPrimaryBroksum(
  tickerInput: string
): Promise<{ data: IdxBandarmologyData; broksumText: string; source: string }> {
  const normTicker = normalizeTickerForMaxlong(tickerInput);
  const startDate60d = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);

  try {
    const [factorsRes, brokersRes, eodVolRes] = await Promise.all([
      fetchMaxlong(`/api/bandarmology/ticker/factors?ticker=${encodeURIComponent(normTicker)}`, {
        signal: AbortSignal.timeout(6000),
      }),
      fetchBroksumTickerBrokers(normTicker).catch(() => ({ ok: false, data: null })),
      fetchMaxlong(
        `/api/eod/history?ticker=${encodeURIComponent(normTicker)}&startDate=${startDate60d}&format=json`,
        { signal: AbortSignal.timeout(6000) }
      ).catch((): MaxlongApiResponse<any> => ({ ok: false, status: 500 })),
    ]);

    if (factorsRes.ok && factorsRes.data?.latest) {
      const f = factorsRes.data.latest;
      const targetDate = f.date || new Date().toISOString().slice(0, 10);
      const brokersList: any[] =
        brokersRes && brokersRes.ok && Array.isArray((brokersRes.data as any)?.records)
          ? (brokersRes.data as any).records
          : [];

      const topBuyers = mapTopBrokers(f.topNetBuyers, brokersList, 'ACCUMULATION');
      const topSellers = mapTopBrokers(f.topNetSellers, brokersList, 'DISTRIBUTION');

      const bandarSide =
        (f.bandarSide as any) ||
        (f.bandarValue > 0 ? 'ACCUMULATION' : f.bandarValue < 0 ? 'DISTRIBUTION' : 'NEUTRAL');
      const volumeStats = await resolveBroksumVolumeStats(tickerInput, targetDate, eodVolRes);

      const data: IdxBandarmologyData = {
        ticker: normTicker,
        date: targetDate,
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
        volume: volumeStats,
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

  // Fallback to IDX Terminal (Yahoo has no Indonesian broker summary feed; enrich volume from Yahoo if missing)
  const fbData = await fetchIdxTickerData(tickerInput);
  if (!fbData) {
    throw new Error(`Data Broker Summary / Bandarmologi untuk ${tickerInput.toUpperCase()} tidak ditemukan.`);
  }
  if (fbData.volume.latest <= 0) {
    const yhFallback = await fetchStockData(tickerInput).catch(() => null);
    const yhVol = yhFallback?.bars ? computeVolumeStatsFromBars(yhFallback.bars, fbData.date) : null;
    if (yhVol) {
      fbData.volume = yhVol;
    }
  }
  return {
    data: fbData,
    broksumText: formatIdxBroksumToText(fbData),
    source: 'idx-terminal-fallback',
  };
}

const inFlightScreener = new Map<'normal' | 'force', Promise<{ result: ScreenerResult; source: string }>>();

/**
 * Primary Stock Screener (strict priority: Maxlong Official -> Yahoo Finance -> IDX Terminal,
 * with in-flight singleflight coalescing to prevent upstream storms):
 * 1. Tries official Maxlong Screener API (/api/screener/max?limit=1000) with full buy grid & precomputed indicators.
 * 2. If unavailable, falls back to Yahoo Finance Kompas 100 Screener Engine.
 * 3. If Yahoo fails or yields no setups, falls back to public IDX Terminal screener.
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
    console.warn('[Maxlong] Official screener failed or timed out, trying Yahoo Finance fallback:', err.message);
  }

  // Fallback 1: Yahoo Finance Kompas 100 Engine
  let yahooResult: ScreenerResult | null = null;
  try {
    yahooResult = await runKompas100Screener(force);
    if (yahooResult && yahooResult.signals.length > 0) {
      return {
        source: 'yahoo-kompas100-fallback',
        result: yahooResult,
      };
    }
  } catch (err: any) {
    console.warn('[Maxlong] Fallback 1 (Yahoo Finance Screener) failed:', err.message);
  }

  // Fallback 2: IDX Terminal Screener
  try {
    const liveResult = await fetchLiveMaxlongScreener();
    if (liveResult && liveResult.signals.length > 0) {
      return {
        source: 'idx-terminal-fallback',
        result: liveResult,
      };
    }
  } catch (err: any) {
    console.warn('[Maxlong] Fallback 2 (IDX Terminal) failed:', err.message);
  }

  if (yahooResult) {
    return {
      source: 'yahoo-kompas100-fallback',
      result: yahooResult,
    };
  }

  throw new Error('Data Screener gagal dimuat dari Maxlong, Yahoo Finance, maupun IDX Terminal.');
}
