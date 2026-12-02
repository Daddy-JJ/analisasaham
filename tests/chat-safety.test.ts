import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeChatHistory,
  detectTicker,
  resolveChatTarget,
  shouldShowBandarmologyForTicker,
} from '../lib/chat-context';

test('Chat Safety: sanitizes empty parts, strips leading model turns, and merges consecutive roles immutably', () => {
  const rawHistory = [
    { role: 'assistant', content: 'Pesan model yatim di awal setelah slice(-10)' },
    { role: 'user', content: 'Analisa BBCA dong' },
    { role: 'assistant', content: '' }, // empty placeholder from cancelled stream
    { role: 'user', content: '   ' }, // whitespace-only message
    { role: 'assistant', content: undefined as unknown as string },
    { role: 'user', content: null as unknown as string },
    { role: 'user', content: 'Lanjut fase 2' }, // consecutive user after empty assistant removed
    { role: 'assistant', content: 'BBCA sedang berada dalam fase akumulasi Wave 3.' },
    { role: 'assistant', content: 'Target Fib 1.618 di Rp 10.500.' },
  ];
  const snapshot = JSON.stringify(rawHistory);

  const validHistory = sanitizeChatHistory(rawHistory);

  assert.strictEqual(JSON.stringify(rawHistory), snapshot, 'Input history must not be mutated');
  assert.strictEqual(validHistory.length, 2, 'Consecutive same-role turns should merge into user + model');
  assert.strictEqual(validHistory[0].role, 'user');
  assert.strictEqual(validHistory[0].parts[0].text, 'Analisa BBCA dong\n\nLanjut fase 2');
  assert.strictEqual(validHistory[1].role, 'model');
  assert.strictEqual(
    validHistory[1].parts[0].text,
    'BBCA sedang berada dalam fase akumulasi Wave 3.\n\nTarget Fib 1.618 di Rp 10.500.'
  );

  for (const msg of validHistory) {
    assert.ok(msg.parts[0].text.trim().length > 0, 'Every text part must be non-empty');
  }
});

test('Chat Safety: detectTicker maps IHSG/BBCA accurately and rejects RISK and multi-ticker screener prompts', () => {
  assert.strictEqual(detectTicker('IHSG fase 1 wave count analisa arah market'), '^JKSE');
  assert.strictEqual(detectTicker('Analisa BBCA fase 1 step auto'), 'BBCA');
  assert.strictEqual(detectTicker('Cek kondisi teknikal BBCA.JK hari ini'), 'BBCA');
  assert.strictEqual(detectTicker('Evaluasi rasio RISK terhadap reward'), null);
  assert.strictEqual(detectTicker('RISK'), null);

  const screenerPrompt =
    'Berikut hasil screening harian MaX V7.30 dari Radar Saham BEI (Fokus G ACC, Breakout, dan Gamma):\n\n' +
    '1. **ASPR** (Rp 200, +4,00%) - Sinyal: G ACC\n' +
    '2. **MANG** (Rp 150, +3,50%) - Sinyal: BETA BREAKOUT\n' +
    '3. **VOKS** (Rp 300, +2,10%) - Sinyal: SMART GAMMA\n\n' +
    'Evaluasi rasio Risk to Reward (R:R) dari masing-masing emiten.';
  assert.strictEqual(detectTicker(screenerPrompt), null);
});

test('Chat Safety: resolveChatTarget isolates screener/general modes from stale ticker and broksumText', () => {
  const screenerTarget = resolveChatTarget({
    mode: 'screener',
    ticker: 'SRTG',
    broksumText: 'Emiten: SRTG\nAK 100K 5.0B 500',
    prompt: 'Berikut hasil screening harian MaX V7.30: 1. **ASPR** 2. **MANG** 3. **VOKS**',
  });

  assert.strictEqual(screenerTarget.mode, 'screener');
  assert.strictEqual(screenerTarget.resolvedTicker, null);
  assert.strictEqual(screenerTarget.allowBroksum, false);
  assert.strictEqual(screenerTarget.effectiveBroksumText, '');
  assert.strictEqual(screenerTarget.shouldFetchMarketData, false);
  assert.strictEqual(screenerTarget.shouldIsolateHistory, true);

  const tickerTarget = resolveChatTarget({
    mode: 'ticker',
    ticker: 'SRTG',
    broksumText: 'Emiten: SRTG\nAK 100K 5.0B 500',
    prompt: 'Lanjut fase 3 bandarmology',
  });

  assert.strictEqual(tickerTarget.mode, 'ticker');
  assert.strictEqual(tickerTarget.resolvedTicker, 'SRTG');
  assert.strictEqual(tickerTarget.allowBroksum, true);
  assert.strictEqual(tickerTarget.effectiveBroksumText, 'Emiten: SRTG\nAK 100K 5.0B 500');
  assert.strictEqual(tickerTarget.shouldFetchMarketData, true);
  assert.strictEqual(tickerTarget.shouldIsolateHistory, false);
});

test('Layout Visibility: shouldShowBandarmologyForTicker hides index aliases and allows stock tickers', () => {
  assert.strictEqual(shouldShowBandarmologyForTicker('IHSG'), false);
  assert.strictEqual(shouldShowBandarmologyForTicker('JKSE'), false);
  assert.strictEqual(shouldShowBandarmologyForTicker('^JKSE'), false);
  assert.strictEqual(shouldShowBandarmologyForTicker('composite'), false);
  assert.strictEqual(shouldShowBandarmologyForTicker('SRSN'), true);
  assert.strictEqual(shouldShowBandarmologyForTicker('bbca.jk'), true);
  assert.strictEqual(shouldShowBandarmologyForTicker(''), true);
});
