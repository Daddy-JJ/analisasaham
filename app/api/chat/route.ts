import { NextRequest, NextResponse } from 'next/server';
import { getGeminiModel, buildContextPrompt, SUPPORTED_MODELS } from '@/lib/gemini';
import { normalizeTicker, type StockQuoteData } from '@/lib/yahoo-finance';
import { fetchPrimaryStockData, fetchBandarmologyFactors } from '@/lib/maxlong-client';
import { fetchIdxTickerData, formatIdxBroksumToText, type IdxBandarmologyData } from '@/lib/idx-terminal';

export const dynamic = 'force-dynamic';

function detectTicker(text: string): string | null {
  if (/\b(ihsg|\^jkse|composite)\b/i.test(text)) {
    return '^JKSE';
  }
  const match = text.match(/\b([A-Za-z]{4})(\.jk)?\b/i);
  if (match) {
    const candidate = match[1].toUpperCase();
    const excluded = ['FASE', 'STEP', 'AUTO', 'DARI', 'PADA', 'AKAN', 'BISA', 'YANG', 'IKUT', 'BUAT', 'USER', 'APSS', 'CHAT', 'DATA', 'VIEW', 'CEK'];
    if (!excluded.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { prompt, ticker: inputTicker, broksumText, history = [] } = body;

    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ ok: false, message: 'Prompt tidak boleh kosong.' }, { status: 400 });
    }

    const resolvedTicker = inputTicker ? inputTicker.trim() : detectTicker(prompt);
    let stockData: StockQuoteData | null = null;
    let maxlongData: any = null;
    let idxData: IdxBandarmologyData | null = null;
    let effectiveBroksumText = broksumText;

    if (resolvedTicker) {
      try {
        stockData = await fetchPrimaryStockData(resolvedTicker);
      } catch (err: any) {
        console.warn(`Could not fetch data for ticker ${resolvedTicker}:`, err.message);
      }

      // Priority 1: Private Maxlong factors (if authenticated with API Key/OAuth)
      try {
        const mlRes = await fetchBandarmologyFactors(resolvedTicker);
        if (mlRes.ok && mlRes.data) {
          maxlongData = mlRes.data;
        }
      } catch (e) {
        // ignore if not connected
      }

      // Priority 2: Public IDX Terminal (Zero-Auth Live Broker Summary, Bandarmology, Volume)
      try {
        idxData = await fetchIdxTickerData(resolvedTicker);
        // If user didn't manually provide broksumText, automatically populate from live IDX EOD
        if ((!effectiveBroksumText || effectiveBroksumText.trim().length === 0) && idxData) {
          effectiveBroksumText = formatIdxBroksumToText(idxData);
        }
      } catch (e: any) {
        console.warn(`Could not fetch IDX terminal data for ${resolvedTicker}:`, e.message);
      }
    }

    const enrichedPrompt = buildContextPrompt(prompt, stockData, effectiveBroksumText, maxlongData, idxData);

    // Filter unique models to try in order
    const candidateModels = Array.from(new Set(SUPPORTED_MODELS));
    let lastError: any = null;
    let streamResult: any = null;

    // Prepare valid history: Gemini API rejects empty/whitespace text parts with HTTP 400
    const validHistory = history
      .filter((item: any) => typeof item?.content === 'string' && item.content.trim().length > 0)
      .map((item: any) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.content.trim() }],
      }));

    for (const modelCandidate of candidateModels) {
      try {
        const model = getGeminiModel(modelCandidate);
        const chat = model.startChat({
          history: validHistory,
        });

        streamResult = await chat.sendMessageStream(enrichedPrompt);
        break; // Successfully started stream
      } catch (err: any) {
        console.warn(`Model ${modelCandidate} failed:`, err.message);
        lastError = err;
        // Continue to next candidate model
      }
    }

    if (!streamResult) {
      throw lastError || new Error('Semua model Gemini sedang sibuk. Silakan coba kembali sesaat lagi.');
    }

    // Stream the response back to client
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let isClosed = false;
        const safeEnqueue = (payload: string): boolean => {
          if (isClosed || controller.desiredSize === null) return false;
          try {
            controller.enqueue(encoder.encode(payload));
            return true;
          } catch {
            isClosed = true;
            return false;
          }
        };

        if (stockData) {
          const { csvHistory, ...safeStockData } = stockData;
          const metaPayload = JSON.stringify({
            type: 'meta',
            stockData: safeStockData,
          });
          safeEnqueue(`event: meta\ndata: ${metaPayload}\n\n`);
        }

        try {
          for await (const chunk of streamResult.stream) {
            if (isClosed || controller.desiredSize === null) break;
            const chunkText = chunk.text();
            if (chunkText) {
              const dataPayload = JSON.stringify({
                type: 'text',
                content: chunkText,
              });
              if (!safeEnqueue(`event: text\ndata: ${dataPayload}\n\n`)) {
                break;
              }
            }
          }
          safeEnqueue(`event: done\ndata: {}\n\n`);
        } catch (streamErr: any) {
          console.error('Streaming error during iteration:', streamErr);
          const errPayload = JSON.stringify({
            type: 'error',
            message: streamErr.message || 'Stream generation failed.',
          });
          safeEnqueue(`event: error\ndata: ${errPayload}\n\n`);
        } finally {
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
  } catch (error: any) {
    console.error('Chat endpoint error:', error);
    return NextResponse.json(
      {
        ok: false,
        message: error.message || 'Terjadi kesalahan saat memproses permintaan.',
      },
      { status: 500 }
    );
  }
}
