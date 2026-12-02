import { KOMPAS_100_UNIVERSE, type Kompas100Stock } from './kompas100';

export interface ScreenerItem {
  ticker: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  rvol: number; // Relative Volume vs 20-day average
  rsi14: number;
  ma20: number;
  ma50: number;
  trend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS';
  signal:
    | 'BETA BREAKOUT'
    | 'SMART SNIPER'
    | 'V-SHAPE'
    | 'EARLY SWEEP'
    | 'SMART GAMMA'
    | 'PULLBACK'
    | 'G ACC'
    | 'FILTERED'
    | (string & {});
  grade: 'A+ ELITE' | 'A HIGH QUALITY' | 'B WATCHLIST' | 'FILTERED' | (string & {});
  score: number;
  buyGrid: {
    buy1: number;
    buy2: number;
    buy3?: number;
    buy4?: number;
    stopLoss: number;
    target1: number;
    target2: number;
    rewardRisk: string;
    slPercent?: number;
    tp1Percent?: number;
    tp2Percent?: number;
    rewardRiskTp2?: string;
  };
  logicNotes?: string;
  strategy?: string;
  activeSignals?: string[];
  confluence?: {
    count: number;
    isConfluence: boolean;
    scanners: string[];
    label: string;
  };
}

export interface ScreenerResult {
  scanDate: string;
  totalScreened: number;
  totalSignals: number;
  signals: ScreenerItem[];
  allResults?: ScreenerItem[];
  isCached: boolean;
  cachedAt: string;
}

/**
 * Normalizes a raw screener record (from Maxlong EOD API or IDX Terminal)
 * into a strongly-typed ScreenerItem with buyGrid, confluence, and ratings.
 */
export function normalizeScreenerRecord(
  r: any,
  kompasMap: Map<string, Kompas100Stock>
): ScreenerItem | null {
  if (!r || r.activeSignal !== true) return null;

  const primary = (r.signal || '').toUpperCase();
  const activeSig = (
    typeof r.activeSignals === 'string'
      ? r.activeSignals
      : Array.isArray(r.activeSignals)
        ? r.activeSignals.join(' ')
        : ''
  ).toUpperCase();

  const isTargetSignal =
    primary === 'G ACC' ||
    primary === 'BETA BREAKOUT' ||
    primary === 'SMART GAMMA' ||
    activeSig.includes('G ACC') ||
    activeSig.includes('BETA BREAKOUT') ||
    activeSig.includes('SMART GAMMA');

  if (!isTargetSignal) return null;

  const kompas = kompasMap.get(r.ticker);
  const changePct = typeof r.changePct === 'number' ? r.changePct : 0;
  const price = typeof r.price === 'number' ? r.price : 0;
  const change = price * (changePct / 100);

  // Classify scanners
  const matchedScanners: string[] = [];
  if (primary === 'G ACC' || activeSig.includes('G ACC') || primary.includes('GAMMA ACCUM')) {
    matchedScanners.push('G ACC');
  }
  if (primary === 'BETA BREAKOUT' || activeSig.includes('BETA BREAKOUT') || primary.includes('BREAKOUT')) {
    matchedScanners.push('BETA BREAKOUT');
  }
  if (primary === 'SMART GAMMA' || activeSig.includes('SMART GAMMA') || (primary.includes('GAMMA') && !matchedScanners.includes('G ACC'))) {
    matchedScanners.push('SMART GAMMA');
  }

  const count = matchedScanners.length;
  const isConfluence = count >= 2;
  const confluenceLabel = isConfluence ? `${count}x CONFLUENCE` : 'SINGLE';

  // Buy grid calculation & pass-through
  const entry = r.buy1 || price;
  const sl = r.stopLoss || Math.round(price * 0.9);
  const tp1 = r.tp1 || Math.round(price * 1.15);
  const tp2 = r.tp2 || Math.round(price * 1.3);

  const riskPts = entry - sl;
  const slPercent = r.riskBuy1Pct != null ? -Number(r.riskBuy1Pct) : (entry > 0 ? ((sl - entry) / entry) * 100 : -10);
  const tp1Percent = r.upsideBuy1Pct != null ? Number(r.upsideBuy1Pct) : (entry > 0 ? ((tp1 - entry) / entry) * 100 : 15);
  const tp2Percent = entry > 0 ? ((tp2 - entry) / entry) * 100 : 30;

  const rr1Val = riskPts > 0 && tp1 > entry ? (tp1 - entry) / riskPts : null;
  const rrTp1 = r.rewardRiskBuy1 != null ? `1:${Number(r.rewardRiskBuy1).toFixed(1)}` : (rr1Val !== null ? `1:${rr1Val.toFixed(1)}` : '-');
  const rrTp2 = r.rewardRiskAvg != null ? `1:${Number(r.rewardRiskAvg).toFixed(1)}` : '-';

  return {
    ticker: r.ticker,
    name: kompas?.name || `${r.ticker} Tbk`,
    sector: kompas?.sector || r.structure || 'IDX Equity',
    price,
    change,
    changePercent: changePct,
    volume: r.volume || 0,
    rvol: r.rvol || 1,
    rsi14: r.rsi || 50,
    ma20: r.ema21 || 0,
    ma50: r.ema50 || 0,
    trend: r.trend === 'UPTREND' ? 'UPTREND' : r.trend === 'DOWNTREND' ? 'DOWNTREND' : 'SIDEWAYS',
    signal: (r.signal || 'WATCHLIST') as any,
    grade: (r.score || 0) >= 5200 ? 'A+ ELITE' : (r.score || 0) >= 4500 ? 'A HIGH QUALITY' : 'B WATCHLIST',
    score: r.score || 0,
    logicNotes: r.logicNotes,
    strategy: r.strategy,
    activeSignals: Array.isArray(r.activeSignals) ? r.activeSignals : (typeof r.activeSignals === 'string' ? [r.activeSignals] : []),
    buyGrid: {
      buy1: entry,
      buy2: r.buy2 || Math.round(price * 0.96),
      buy3: r.buy3,
      buy4: r.buy4,
      stopLoss: sl,
      target1: tp1,
      target2: tp2,
      rewardRisk: rrTp1,
      slPercent,
      tp1Percent,
      tp2Percent,
      rewardRiskTp2: rrTp2,
    },
    confluence: {
      count,
      isConfluence,
      scanners: matchedScanners,
      label: confluenceLabel,
    },
  };
}

// In-Memory Daily Cache
let cachedScreener: {
  date: string;
  result: ScreenerResult;
  timestamp: number;
} | null = null;

// User agents to rotate gently
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchTickerBars(ticker: string, userAgent: string) {
  const symbol = encodeURIComponent(`${ticker}.JK`);
  // Use range=3mo (~65 bars) to satisfy MA50 and MA20 calculation
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=3mo`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: {
      'User-Agent': userAgent,
      'Accept': 'application/json',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
    },
    next: { revalidate: 3600 },
  });

  if (!res.ok) return null;
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result || !result.timestamp || result.timestamp.length < 20) return null;

  const quote = result.indicators?.quote?.[0] || {};
  const opens = quote.open || [];
  const highs = quote.high || [];
  const lows = quote.low || [];
  const closes = quote.close || [];
  const volumes = quote.volume || [];
  const timestamps = result.timestamp || [];

  const validCloses: number[] = [];
  const validOpens: number[] = [];
  const validHighs: number[] = [];
  const validLows: number[] = [];
  const validVolumes: number[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    if (closes[i] != null && opens[i] != null && highs[i] != null && lows[i] != null) {
      validCloses.push(Number(closes[i].toFixed(2)));
      validOpens.push(Number(opens[i].toFixed(2)));
      validHighs.push(Number(highs[i].toFixed(2)));
      validLows.push(Number(lows[i].toFixed(2)));
      validVolumes.push(volumes[i] ?? 0);
    }
  }

  if (validCloses.length < 20) return null;

  return { closes: validCloses, opens: validOpens, highs: validHighs, lows: validLows, volumes: validVolumes, meta: result.meta };
}

function calculateSMA(data: number[], window: number): number {
  const slice = data.slice(-window);
  return Number((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(2));
}

function calculateRSI(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) {
      avgGain = (avgGain * (period - 1) + diff) / period;
      avgLoss = (avgLoss * (period - 1)) / period;
    } else {
      avgGain = (avgGain * (period - 1)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.abs(diff)) / period;
    }
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

export async function runKompas100Screener(forceRefresh = false): Promise<ScreenerResult> {
  const todayStr = new Date().toISOString().split('T')[0];
  const CACHE_TTL_MS = 15 * 60 * 1000; // 15-minute TTL to prevent stale pre-market prices

  // Return cached result if scanned within 15 mins today and not force refreshed
  if (
    !forceRefresh &&
    cachedScreener &&
    cachedScreener.date === todayStr &&
    Date.now() - cachedScreener.timestamp < CACHE_TTL_MS
  ) {
    return {
      ...cachedScreener.result,
      isCached: true,
    };
  }

  const screenedItems: ScreenerItem[] = [];
  // Scan top liquid universe (top 40) to guarantee fast response within serverless timeouts
  const TARGET_UNIVERSE = KOMPAS_100_UNIVERSE.slice(0, 40);
  const BATCH_SIZE = 10;
  const BATCH_DELAY = 40;

  for (let i = 0; i < TARGET_UNIVERSE.length; i += BATCH_SIZE) {
    const batch = TARGET_UNIVERSE.slice(i, i + BATCH_SIZE);
    const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

    const promises = batch.map(async (stock) => {
      try {
        const bars = await fetchTickerBars(stock.ticker, ua);
        if (!bars) return null;

        const { closes, opens, highs, lows, volumes, meta } = bars;
        const len = closes.length;
        const currentPrice = Number(closes[len - 1].toFixed(2));
        const prevClose = Number(closes[len - 2].toFixed(2));
        const currentOpen = Number(opens[opens.length - 1].toFixed(2));
        const change = Number((currentPrice - prevClose).toFixed(2));
        const changePercent = Number(((change / prevClose) * 100).toFixed(2));

        const ma20 = calculateSMA(closes, 20);
        const ma50 = closes.length >= 50 ? calculateSMA(closes, 50) : ma20;
        const rsi14 = calculateRSI(closes, 14);

        // Relative Volume (RVOL)
        const recentVolumes = volumes.slice(-20);
        const avgVol20 = recentVolumes.reduce((a: number, b: number) => a + b, 0) / recentVolumes.length;
        const currentVol = volumes[volumes.length - 1] || 0;
        const rvol = avgVol20 > 0 ? Number((currentVol / avgVol20).toFixed(2)) : 1.0;

        // High/Low of last 20 days
        const high20 = Math.max(...highs.slice(-20));
        const low20 = Math.min(...lows.slice(-20));

        // Evaluate Trend
        let trend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS' = 'SIDEWAYS';
        if (currentPrice > ma20 && currentPrice > ma50) trend = 'UPTREND';
        else if (currentPrice < ma20 && currentPrice < ma50) trend = 'DOWNTREND';

        // 3 Active Scanners: Beta Breakout, G Acc, Smart Gamma
        const isBreakout =
          currentPrice >= ma20 &&
          currentPrice >= high20 * 0.985 &&
          rvol >= 1.25 &&
          rsi14 >= 52 &&
          changePercent > 0;

        const isGAcc =
          trend === 'UPTREND' &&
          rsi14 >= 56 &&
          rsi14 <= 74 &&
          changePercent >= 0 &&
          rvol >= 1.1;

        const isGamma =
          rsi14 >= 36 &&
          rsi14 <= 55 &&
          currentPrice >= low20 * 1.01 &&
          currentPrice >= currentOpen &&
          rvol >= 1.15;

        const matchedScanners: string[] = [];
        if (isGAcc) matchedScanners.push('G ACC');
        if (isBreakout) matchedScanners.push('BREAKOUT');
        if (isGamma) matchedScanners.push('GAMMA');

        let signal: ScreenerItem['signal'] = 'FILTERED';
        let grade: ScreenerItem['grade'] = 'FILTERED';
        let score = 50;

        if (matchedScanners.length > 0) {
          signal = isBreakout ? 'BETA BREAKOUT' : isGAcc ? 'G ACC' : 'SMART GAMMA';
          grade = matchedScanners.length > 1 ? 'A+ ELITE' : rvol >= 1.5 ? 'A HIGH QUALITY' : 'B WATCHLIST';
          score = Math.min(98, Math.round(70 + matchedScanners.length * 10 + rvol * 5));
        }

        const confluence = {
          count: matchedScanners.length,
          isConfluence: matchedScanners.length > 1,
          scanners: matchedScanners,
          label: matchedScanners.length > 1 ? `${matchedScanners.length}X CONFLUENCE` : '',
        };

        // Calculate Buy Grid and Risk/Reward
        const buy1 = currentPrice;
        const buy2 = Math.round(ma20 > currentPrice ? currentPrice * 0.98 : ma20);
        const stopLoss = Math.round(Math.min(low20, buy2 * 0.96));
        const target1 = Math.round(currentPrice * 1.07);
        const target2 = Math.round(currentPrice * 1.14);

        const risk = currentPrice - stopLoss;
        const reward = target1 - currentPrice;
        const reward2 = target2 - currentPrice;
        const rrRatio = risk > 0 && reward > 0 ? (reward / risk).toFixed(1) : '-';
        const rr2Ratio = risk > 0 && reward2 > 0 ? (reward2 / risk).toFixed(1) : '-';
        const slPercent = currentPrice > 0 ? ((stopLoss - currentPrice) / currentPrice) * 100 : -5;
        const tp1Percent = currentPrice > 0 ? ((target1 - currentPrice) / currentPrice) * 100 : 7;
        const tp2Percent = currentPrice > 0 ? ((target2 - currentPrice) / currentPrice) * 100 : 14;

        const item: ScreenerItem = {
          ticker: stock.ticker,
          name: stock.name,
          sector: stock.sector,
          price: currentPrice,
          change,
          changePercent,
          volume: currentVol,
          rvol,
          rsi14,
          ma20,
          ma50,
          trend,
          signal,
          grade,
          score,
          confluence: confluence.count > 0 ? confluence : undefined,
          buyGrid: {
            buy1,
            buy2,
            stopLoss,
            target1,
            target2,
            rewardRisk: `1:${rrRatio}`,
            slPercent,
            tp1Percent,
            tp2Percent,
            rewardRiskTp2: `1:${rr2Ratio}`,
          },
        };

        return item;
      } catch (err) {
        return null;
      }
    });

    const results = await Promise.allSettled(promises);
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        screenedItems.push(r.value);
      }
    }

    // Polite delay between batches
    if (i + BATCH_SIZE < TARGET_UNIVERSE.length) {
      await sleep(BATCH_DELAY);
    }
  }

  // Filter only active signals (not FILTERED) and sort by score descending
  const activeSignals = screenedItems
    .filter((s) => s.signal !== 'FILTERED')
    .sort((a, b) => b.score - a.score);

  const finalResult: ScreenerResult = {
    scanDate: todayStr,
    totalScreened: screenedItems.length,
    totalSignals: activeSignals.length,
    signals: activeSignals,
    isCached: false,
    cachedAt: new Date().toLocaleTimeString('id-ID'),
  };

  // Cache in memory for subsequent requests today
  cachedScreener = {
    date: todayStr,
    result: finalResult,
    timestamp: Date.now(),
  };

  return finalResult;
}
