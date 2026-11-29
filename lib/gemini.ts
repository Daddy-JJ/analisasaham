import { GoogleGenAI, ThinkingLevel, type GenerateContentConfig } from '@google/genai';
import { IDX_PRO_SYSTEM_INSTRUCTION, IDX_SCREENER_SYSTEM_INSTRUCTION } from './system-prompt';
import type { StockQuoteData } from './yahoo-finance';
import { parseBroksumText, formatRupiahShort, formatDotNumber } from './broksum-parser';
import { type IdxBandarmologyData, formatIdrCompact } from './idx-terminal';
import type { ChatMode } from './chat-context';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;

const DEPRECATED_MODEL_PATTERN = /^gemini-(1\.5|2\.0|2\.5)-/i;

/**
 * Resolves the active Gemini model ID, upgrading deprecated 1.5/2.0/2.5 environment overrides to gemini-4-hydrogen.
 */
export function resolveGeminiModelName(envModel = process.env.GEMINI_MODEL): string {
  const trimmed = (envModel || '').trim();
  if (!trimmed) {
    return DEFAULT_GEMINI_MODEL;
  }
  if (DEPRECATED_MODEL_PATTERN.test(trimmed)) {
    console.warn(
      `[Gemini] GEMINI_MODEL="${trimmed}" sudah usang (deprecated). Menggunakan "${DEFAULT_GEMINI_MODEL}".`
    );
    return DEFAULT_GEMINI_MODEL;
  }
  return trimmed;
}

export const SUPPORTED_MODELS: string[] = Array.from(
  new Set([resolveGeminiModelName(), ...FALLBACK_GEMINI_MODELS])
);

/**
 * Returns the ordered candidate Gemini models list for request-time fallback.
 */
export function getCandidateGeminiModels(): string[] {
  return Array.from(new Set([resolveGeminiModelName(), ...FALLBACK_GEMINI_MODELS]));
}

/**
 * Instantiates a server-side GoogleGenAI client using GEMINI_API_KEY.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di Environment Variables (.env.local / Vercel).');
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

/**
 * Selects the system instruction matching the active chat mode.
 */
export function getSystemInstructionForMode(mode: ChatMode = 'ticker'): string {
  return mode === 'screener' ? IDX_SCREENER_SYSTEM_INSTRUCTION : IDX_PRO_SYSTEM_INSTRUCTION;
}

/**
 * Builds Gemini generation config using Gemini 3/4 thinkingConfig without legacy temperature/topP overrides.
 */
export function buildGeminiChatConfig(
  mode: ChatMode = 'ticker',
  abortSignal?: AbortSignal
): GenerateContentConfig {
  return {
    systemInstruction: getSystemInstructionForMode(mode),
    maxOutputTokens: 32768,
    thinkingConfig: {
      thinkingLevel: ThinkingLevel.MEDIUM,
    },
    ...(abortSignal ? { abortSignal } : {}),
  };
}

function buildIdxContextSection(idxData: IdxBandarmologyData): string {
  let out = `\n--- DATA LIVE TERVERIFIKASI IDX EOD: BROKER SUMMARY, BANDARMOLOGI & VOLUME ---\n`;
  out += `Sumber: Bursa Efek Indonesia (IDX EOD Data Terminal)\n`;
  out += `Ticker: ${idxData.ticker} | Tanggal Data: ${idxData.date}\n`;
  out += `Status Akumulasi/Distribusi Bandar: ${idxData.bandarSide} (Nilai Net Bandar: ${formatIdrCompact(idxData.bandarValue)})\n`;
  out += `Konsentrasi Bandar (Top 3/5): ${idxData.brokerConcentrationPct.toFixed(1)}%\n`;
  const streakInfo =
    idxData.foreignStreakLength > 1
      ? ` (${idxData.foreignStreakLength} hari berturut-turut ${idxData.foreignStreakSide})`
      : '';
  out += `Foreign Flow: Net ${idxData.netForeignValue >= 0 ? 'Buy' : 'Sell'} ${formatIdrCompact(idxData.netForeignValue)}${streakInfo} (Total Foreign Buy: ${formatIdrCompact(idxData.foreignBuyValue)} vs Sell: ${formatIdrCompact(idxData.foreignSellValue)})\n`;
  out += `Analisis Volume: ${(idxData.volume.latest / 100).toLocaleString('id-ID')} lot (${idxData.volume.ratio.toFixed(2)}x rata-rata 20 hari - Sinyal: ${idxData.volume.signal})\n`;

  out += `\nTop 5 Broker Pembeli (Net Buyers):\n`;
  idxData.topBuyers.slice(0, 5).forEach((b, idx) => {
    const netLotStr = Math.abs(b.netLot || b.volumeLot).toLocaleString('id-ID');
    const avgStr = b.avgPrice.toLocaleString('id-ID');
    const valStr = formatIdrCompact(Math.abs(b.netValue || b.value));
    const groupTag = b.isForeign ? ' [ASING]' : '';
    out += `${idx + 1}. ${b.code}: Net Buy ${netLotStr} lot @ Avg Rp ${avgStr} (${valStr})${groupTag}\n`;
  });

  out += `\nTop 5 Broker Penjual (Net Sellers):\n`;
  idxData.topSellers.slice(0, 5).forEach((s, idx) => {
    const netLotStr = Math.abs(s.netLot || s.volumeLot).toLocaleString('id-ID');
    const avgStr = s.avgPrice.toLocaleString('id-ID');
    const valStr = formatIdrCompact(-Math.abs(s.netValue || s.value));
    const groupTag = s.isForeign ? ' [ASING]' : '';
    out += `${idx + 1}. ${s.code}: Net Sell ${netLotStr} lot @ Avg Rp ${avgStr} (${valStr})${groupTag}\n`;
  });

  if (idxData.multiday && (idxData.multiday.accumulators.length > 0 || idxData.multiday.distributors.length > 0)) {
    out += `\nHistori Akumulasi Multi-Day (${idxData.multiday.days} Hari Terakhir):\n`;
    const accList = idxData.multiday.accumulators.slice(0, 3).map((a) => `${a.code} (${formatIdrCompact(a.net)})`).join(', ');
    const distList = idxData.multiday.distributors.slice(0, 3).map((d) => `${d.code} (${formatIdrCompact(d.net)})`).join(', ');
    if (accList) out += `- Top Akumulator: ${accList}\n`;
    if (distList) out += `- Top Distributor: ${distList}\n`;
  }

  out += `\nInstruksi untuk AI: Gunakan data Broker Summary & Bandarmologi resmi di atas sebagai dasar analisis aliran dana (Smart Money), konfirmasi sinyal technical/Elliott Wave, dan tentukan level harga kunci (Average Price broker) sebagai acuan support/resistance bandar.\n`;
  out += `--- AKHIR DATA RESMI IDX TERMINAL ---\n\n`;
  return out;
}

function buildMaxlongContextSection(maxlongData: any): string {
  let out = `\n--- DATA LIVE RESMI MAXLONG EOD / BANDARMOLOGY (TOKEN AUTO-REFRESH) ---\n`;
  out += `Data terverifikasi langsung dari server Maxlong:\n`;
  if (typeof maxlongData === 'string') {
    out += maxlongData.slice(0, 4000);
  } else {
    const factorSummary = {
      ticker: maxlongData.ticker || maxlongData.latest?.ticker,
      latest: maxlongData.latest || maxlongData,
      recentDays: Array.isArray(maxlongData.records)
        ? maxlongData.records.slice(-5).map((r: any) => ({
            date: r.date,
            close: r.close,
            bandarSide: r.bandarSide,
            bandarValue: r.bandarValue,
            netForeignValue: r.netForeignValue,
            brokerConcentrationPct: r.brokerConcentrationPct,
          }))
        : undefined,
    };
    out += JSON.stringify(factorSummary, null, 2);
  }
  out += `\n--- AKHIR DATA RESMI MAXLONG ---\n\n`;
  return out;
}

function buildStockQuoteContextSection(stockData: StockQuoteData): string {
  const sourceLabel = stockData.dataSource === 'maxlong-official' ? 'MAXLONG EOD OFFICIAL' : 'YAHOO FINANCE';
  let out = `\n--- DATA PASAR NYATA (${sourceLabel}) ---\n`;
  out += `Ticker: ${stockData.tickerClean} (${stockData.symbol})\n`;
  out += `Nama Emiten: ${stockData.name}\n`;
  out += `Tanggal Data Terakhir: ${stockData.latestDate}\n`;
  out += `Harga Terakhir: Rp ${formatDotNumber(stockData.price)} (${stockData.change >= 0 ? '+' : ''}${formatDotNumber(stockData.change)} / ${formatDotNumber(stockData.changePercent, 2)}%)\n`;
  out += `Rentang Hari Ini: Low ${formatDotNumber(stockData.low)} - High ${formatDotNumber(stockData.high)} (Open: ${formatDotNumber(stockData.open)}, Prev Close: ${formatDotNumber(stockData.previousClose)})\n`;
  out += `Volume: ${formatDotNumber(stockData.volume)} lot/lembar\n`;
  out += `52-Week Range: Low ${formatDotNumber(stockData.fiftyTwoWeekLow)} - High ${formatDotNumber(stockData.fiftyTwoWeekHigh)}\n`;

  if (stockData.ma20) out += `MA20: ${formatDotNumber(stockData.ma20)}\n`;
  if (stockData.ma50) out += `MA50: ${formatDotNumber(stockData.ma50)}\n`;
  if (stockData.ma200) out += `MA200: ${formatDotNumber(stockData.ma200)}\n`;
  if (stockData.rsi14) out += `RSI (14): ${formatDotNumber(stockData.rsi14, 1)}\n`;
  if (stockData.volumeRatio) out += `Volume Ratio (vs MA20 Volume): ${formatDotNumber(stockData.volumeRatio, 2)}x\n`;

  out += `\nHISTORI EOD OHLCV (90 Hari Terakhir):\n`;
  out += stockData.csvHistory;
  out += `\n--- AKHIR DATA PASAR ---\n\n`;
  return out;
}

function buildBroksumContextSection(broksumText: string, tickerClean: string): string {
  const parsed = parseBroksumText(broksumText, tickerClean);
  if (!parsed.hasData) {
    return `\n--- DATA BROKER SUMMARY (INPUT DARI PENGGUNA) ---\n${broksumText.trim()}\n--- AKHIR DATA BROKER SUMMARY ---\n\n`;
  }

  let out = `\n--- DATA BROKER SUMMARY & BANDARMOLOGY (OPENAPI FORMAT) ---\n`;
  out += `Status / Label Evaluasi: ${parsed.label} (Score: ${parsed.score > 0 ? '+' : ''}${parsed.score}/100, Confidence: ${parsed.confidence.toFixed(2)})\n`;
  out += `Bandar Value (Top 3): ${formatRupiahShort(parsed.bandarValue3)}\n`;
  out += `Bandar Value (Top 5): ${formatRupiahShort(parsed.bandarValue5)}\n`;
  out += `Konsentrasi Buyer: Top 1 = ${formatDotNumber(parsed.buyerConcentration.top1, 1)}%, Top 3 = ${formatDotNumber(parsed.buyerConcentration.top3, 1)}%, Top 5 = ${formatDotNumber(parsed.buyerConcentration.top5, 1)}%\n`;
  out += `Konsentrasi Seller: Top 1 = ${formatDotNumber(parsed.sellerConcentration.top1, 1)}%, Top 3 = ${formatDotNumber(parsed.sellerConcentration.top3, 1)}%, Top 5 = ${formatDotNumber(parsed.sellerConcentration.top5, 1)}%\n`;
  if (parsed.foreignFlow !== null) {
    out += `Net Foreign Flow: ${formatRupiahShort(parsed.foreignFlow)}\n`;
  }
  if (parsed.totalTradedValue !== null) {
    out += `Total Traded Value: ${formatRupiahShort(parsed.totalTradedValue)}\n`;
  }
  out += `\nTop Net Buyer:\n`;
  parsed.topBuyers.forEach((b, i) => {
    const meta = b.brokerName
      ? ` (${b.brokerName} | ${b.classificationLabel || b.category} - ${b.character || ''})`
      : ` [${b.category}]`;
    out += `${i + 1}. ${b.broker}${meta}: ${formatDotNumber(b.lot)} lot @ Avg ${formatDotNumber(b.avgPrice)} (Nilai: ${formatRupiahShort(b.value)})\n`;
  });
  out += `\nTop Net Seller:\n`;
  parsed.topSellers.forEach((s, i) => {
    const meta = s.brokerName
      ? ` (${s.brokerName} | ${s.classificationLabel || s.category} - ${s.character || ''})`
      : ` [${s.category}]`;
    out += `${i + 1}. ${s.broker}${meta}: ${formatDotNumber(s.lot)} lot @ Avg ${formatDotNumber(s.avgPrice)} (Nilai: ${formatRupiahShort(s.value)})\n`;
  });
  if (parsed.orderbook?.hasOrderbook) {
    out += `\n--- DATA ORDERBOOK & TAPE READING (MICROSTRUCTURE) ---\n`;
    if (parsed.orderbook.lastPrice) {
      out += `Last Price: Rp ${formatDotNumber(parsed.orderbook.lastPrice)} (${parsed.orderbook.changePercent !== undefined ? `${parsed.orderbook.changePercent > 0 ? '+' : ''}${formatDotNumber(parsed.orderbook.changePercent, 2)}%` : ''})\n`;
    }
    if (parsed.orderbook.open) {
      out += `Open: ${formatDotNumber(parsed.orderbook.open)} | High: ${formatDotNumber(parsed.orderbook.high)} | Low: ${formatDotNumber(parsed.orderbook.low)} | Prev: ${formatDotNumber(parsed.orderbook.prev)}\n`;
    }
    if (parsed.orderbook.totalBidLot && parsed.orderbook.totalOfferLot) {
      out += `Total Bid: ${formatDotNumber(parsed.orderbook.totalBidLot)} lot vs Total Offer: ${formatDotNumber(parsed.orderbook.totalOfferLot)} lot\n`;
      out += `Bid/Offer Ratio: ${formatDotNumber(parsed.orderbook.bidOfferRatio, 2)}x (Posture: ${parsed.orderbook.orderbookPosture})\n`;
    }
    if (parsed.orderbook.foreignBuy !== undefined && parsed.orderbook.foreignSell !== undefined) {
      out += `Foreign Buy: ${formatRupiahShort(parsed.orderbook.foreignBuy)} | Foreign Sell: ${formatRupiahShort(parsed.orderbook.foreignSell)} | Net Foreign Intraday: ${formatRupiahShort(parsed.orderbook.netForeignIntraday || 0)}\n`;
    }
    if (parsed.orderbook.tapeReadingSignal) {
      out += `Tape Reading Signal: ${parsed.orderbook.tapeReadingSignal}\n`;
    }
    out += `--- AKHIR DATA ORDERBOOK ---\n`;
  }
  if (parsed.reasons.length > 0) {
    out += `\nFakta Analitik Bandarmology & Tape Reading:\n`;
    parsed.reasons.forEach((r) => {
      out += `- ${r}\n`;
    });
  }
  out += `\nOpenAPI 3.1.0 Schemas (BroksumGenericResponse & BandarmologyGenericResponse):\n`;
  out += `Broksum JSON: ${JSON.stringify(parsed.openApiBroksum)}\n`;
  out += `Bandarmology JSON: ${JSON.stringify(parsed.openApiBandarmology)}\n`;
  out += `--- AKHIR DATA BROKER SUMMARY & BANDARMOLOGY ---\n\n`;
  return out;
}

/**
 * Enriches the user prompt with single-ticker market/broksum data only in ticker mode; omits single-stock context in screener/general modes.
 */
export function buildContextPrompt(
  userPrompt: string,
  stockData?: StockQuoteData | null,
  broksumText?: string | null,
  maxlongData?: any | null,
  idxData?: IdxBandarmologyData | null,
  mode: ChatMode = 'ticker'
): string {
  if (mode === 'screener') {
    return `[MODE SCREENER MULTI-SAHAM MAX V7.30 — FOKUS HANYA PADA EMITEN DALAM DAFTAR SCREENING DI BAWAH]\n\nPermintaan Pengguna: "${userPrompt}"`;
  }
  if (mode === 'general') {
    return `Permintaan Pengguna: "${userPrompt}"`;
  }

  let context = '';
  if (idxData) {
    context += buildIdxContextSection(idxData);
  }
  if (maxlongData) {
    context += buildMaxlongContextSection(maxlongData);
  }
  if (stockData) {
    context += buildStockQuoteContextSection(stockData);
  }

  if (broksumText && broksumText.trim().length > 0) {
    context += buildBroksumContextSection(broksumText, stockData?.tickerClean || '');
  } else if (!broksumText && !idxData && stockData) {
    context += `\n[CATATAN DATA: Pengguna belum menempelkan tabel Broker Summary (Broksum) khusus dan data EOD belum tersedia. Lakukan analisa teknikal & Elliott Wave berdasarkan data harga/volume di atas, dan nyatakan bahwa broksum belum dilampirkan].\n\n`;
  }

  return `${context}Permintaan Pengguna: "${userPrompt}"`;
}
