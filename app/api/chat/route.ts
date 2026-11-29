import { NextRequest, NextResponse } from 'next/server';
import type { GenerateContentResponse } from '@google/genai';
import {
  getGeminiClient,
  getCandidateGeminiModels,
  buildGeminiChatConfig,
  buildContextPrompt,
} from '@/lib/gemini';
import {
  resolveChatTarget,
  sanitizeChatHistory,
  normalizeComparableTicker,
  type ChatMode,
} from '@/lib/chat-context';
import type { StockQuoteData } from '@/lib/yahoo-finance';
import { fetchPrimaryStockData, fetchBandarmologyFactors } from '@/lib/maxlong-client';
import { fetchIdxTickerData, formatIdxBroksumToText, type IdxBandarmologyData } from '@/lib/idx-terminal';
import { parseBroksumText } from '@/lib/broksum-parser';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function sanitizePublicErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('gemini_api_key')) {
    return 'GEMINI_API_KEY belum dikonfigurasi di Environment Variables (.env.local / Vercel).';
  }
  if (lower.includes('api key not valid') || lower.includes('permission_denied') || lower.includes('401') || lower.includes('403')) {
    return 'Autentikasi Gemini API gagal. Periksa kembali GEMINI_API_KEY Anda.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Kuota atau batas kecepatan Gemini API sedang penuh. Silakan coba beberapa saat lagi.';
  }
  if (lower.includes('abort')) {
    return 'Permintaan dibatalkan.';
  }
  if (raw.trim().length > 0 && raw.length <= 240 && !/AIza[0-9A-Za-z_-]{10,}/.test(raw)) {
    return raw;
  }
  return 'Terjadi kesalahan saat memproses permintaan Gemini.';
}

async function fetchTickerContextData(
  resolvedTicker: string,
  clientBroksumText: string
): Promise<{
  stockData: StockQuoteData | null;
  maxlongData: unknown;
  idxData: IdxBandarmologyData | null;
  effectiveBroksumText: string;
}> {
  let stockData: StockQuoteData | null = null;
  let maxlongData: unknown = null;
  let idxData: IdxBandarmologyData | null = null;
  let effectiveBroksumText = '';

  if (clientBroksumText.trim().length > 0) {
    const parsedClient = parseBroksumText(clientBroksumText, resolvedTicker);
    const detectedNorm = normalizeComparableTicker(parsedClient.detectedTicker);
    const targetNorm = normalizeComparableTicker(resolvedTicker);
    if (!detectedNorm || detectedNorm === targetNorm) {
      effectiveBroksumText = clientBroksumText;
    }
  }

  const [stockRes, mlRes, idxRes] = await Promise.allSettled([
    fetchPrimaryStockData(resolvedTicker),
    fetchBandarmologyFactors(resolvedTicker),
    fetchIdxTickerData(resolvedTicker),
  ]);

  if (stockRes.status === 'fulfilled') {
    stockData = stockRes.value;
  } else {
    console.warn(`Could not fetch data for ticker ${resolvedTicker}:`, stockRes.reason?.message);
  }

  if (mlRes.status === 'fulfilled' && mlRes.value?.ok && mlRes.value?.data) {
    maxlongData = mlRes.value.data;
  }

  if (idxRes.status === 'fulfilled' && idxRes.value) {
    idxData = idxRes.value;
    if (effectiveBroksumText.trim().length === 0) {
      effectiveBroksumText = formatIdxBroksumToText(idxData);
    }
  } else if (idxRes.status === 'rejected') {
    console.warn(`Could not fetch IDX terminal data for ${resolvedTicker}:`, idxRes.reason?.message);
  }

  return { stockData, maxlongData, idxData, effectiveBroksumText };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, message: 'Payload JSON tidak valid.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const {
      prompt,
      mode: rawMode,
      ticker: inputTicker,
      broksumText,
      history = [],
    } = body as {
      prompt?: unknown;
      mode?: ChatMode;
      ticker?: string | null;
      screenerTickers?: string[];
      broksumText?: string | null;
      history?: Array<{ role?: string; content?: unknown }>;
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return NextResponse.json(
        { ok: false, message: 'Prompt tidak boleh kosong.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const target = resolveChatTarget({
      mode: rawMode,
      ticker: inputTicker,
      prompt: prompt.trim(),
      broksumText,
    });

    let stockData: StockQuoteData | null = null;
    let maxlongData: unknown = null;
    let idxData: IdxBandarmologyData | null = null;
    let effectiveBroksumText = '';

    if (target.shouldFetchMarketData && target.resolvedTicker) {
      const fetched = await fetchTickerContextData(target.resolvedTicker, target.effectiveBroksumText);
      stockData = fetched.stockData;
      maxlongData = fetched.maxlongData;
      idxData = fetched.idxData;
      effectiveBroksumText = fetched.effectiveBroksumText;
    }

    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }

    const enrichedPrompt = buildContextPrompt(
      prompt.trim(),
      stockData,
      effectiveBroksumText,
      maxlongData,
      idxData,
      target.mode
    );

    let validHistory = target.shouldIsolateHistory ? [] : sanitizeChatHistory(history);
    if (validHistory.length > 0 && validHistory[validHistory.length - 1].role === 'user') {
      validHistory = validHistory.slice(0, -1);
    }

    const ai = getGeminiClient();
    const chatConfig = buildGeminiChatConfig(target.mode, request.signal);
    const candidateModels = getCandidateGeminiModels();

    let iterator: AsyncIterator<GenerateContentResponse> | null = null;
    let firstStep: IteratorResult<GenerateContentResponse> | null = null;
    let lastError: unknown = null;

    for (const modelCandidate of candidateModels) {
      if (request.signal.aborted) break;
      try {
        const chat = ai.chats.create({
          model: modelCandidate,
          history: validHistory,
          config: chatConfig,
        });
        const stream = await chat.sendMessageStream({ message: enrichedPrompt });
        const candidateIterator = stream[Symbol.asyncIterator]();
        const candidateFirst = await candidateIterator.next();
        iterator = candidateIterator;
        firstStep = candidateFirst;
        break;
      } catch (err: any) {
        if (request.signal.aborted || err?.name === 'AbortError') {
          throw err;
        }
        console.warn(`Model ${modelCandidate} failed:`, err?.message || err);
        lastError = err;
      }
    }

    if (!iterator || !firstStep) {
      throw lastError || new Error('Semua model Gemini sedang sibuk. Silakan coba kembali sesaat lagi.');
    }

    const encoder = new TextEncoder();
    const activeIterator = iterator;
    const initialStep = firstStep;

    const stream = new ReadableStream({
      async start(controller) {
        let isClosed = false;
        let hasSentText = false;

        const safeEnqueue = (payload: string): boolean => {
          if (isClosed || controller.desiredSize === null || request.signal.aborted) return false;
          try {
            controller.enqueue(encoder.encode(payload));
            return true;
          } catch {
            isClosed = true;
            return false;
          }
        };

        const emitChunk = (chunk: GenerateContentResponse): boolean => {
          const chunkText = chunk.text;
          if (typeof chunkText === 'string' && chunkText.length > 0) {
            hasSentText = true;
            const dataPayload = JSON.stringify({ type: 'text', content: chunkText });
            return safeEnqueue(`event: text\ndata: ${dataPayload}\n\n`);
          }
          return true;
        };

        if (target.mode === 'ticker' && stockData) {
          const { csvHistory: _omitted, ...safeStockData } = stockData;
          const metaPayload = JSON.stringify({ type: 'meta', stockData: safeStockData });
          safeEnqueue(`event: meta\ndata: ${metaPayload}\n\n`);
        }

        try {
          let step = initialStep;
          while (!step.done) {
            if (isClosed || controller.desiredSize === null || request.signal.aborted) break;
            if (!emitChunk(step.value)) break;
            step = await activeIterator.next();
          }

          if (!request.signal.aborted) {
            if (hasSentText) {
              safeEnqueue(`event: done\ndata: {}\n\n`);
            } else {
              const emptyErr = JSON.stringify({
                type: 'error',
                message: 'Gemini tidak menghasilkan teks respons. Silakan coba ulangi permintaan.',
              });
              safeEnqueue(`event: error\ndata: ${emptyErr}\n\n`);
            }
          }
        } catch (streamErr: any) {
          if (!request.signal.aborted && streamErr?.name !== 'AbortError') {
            console.error('Streaming error during iteration:', streamErr);
            const errPayload = JSON.stringify({
              type: 'error',
              message: sanitizePublicErrorMessage(streamErr),
            });
            safeEnqueue(`event: error\ndata: ${errPayload}\n\n`);
          }
        } finally {
          if (request.signal.aborted && typeof activeIterator.return === 'function') {
            activeIterator.return().catch(() => {});
          }
          if (!isClosed && controller.desiredSize !== null) {
            try {
              controller.close();
            } catch {
              // ignore if already closed by consumer
            }
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });
  } catch (error: unknown) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    console.error('Chat endpoint error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: sanitizePublicErrorMessage(error),
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
