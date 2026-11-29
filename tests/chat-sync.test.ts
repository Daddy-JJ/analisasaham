import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySseEventToMessages,
  parseSseChunkLines,
  cleanupAbortedAssistantMessage,
  shouldAcceptMetaStockData,
  formatChatContextLabel,
  type ChatMessage,
} from '../lib/chat-context';

test('Chat Sync: avoids empty assistant bubble before first text chunk and updates immutably', () => {
  const initial: ChatMessage[] = [
    { id: 'u1', role: 'user', content: 'Analisa Screener ASPR, MANG, VOKS' },
  ];

  // Meta or empty text event should NOT create an empty assistant bubble
  const afterMeta = applySseEventToMessages(initial, 'a1', { type: 'meta' });
  assert.strictEqual(afterMeta.length, 1);

  const afterEmptyText = applySseEventToMessages(afterMeta, 'a1', { type: 'text', content: '' });
  assert.strictEqual(afterEmptyText.length, 1);

  // First non-empty chunk lazily creates assistant bubble
  const afterChunk1 = applySseEventToMessages(afterEmptyText, 'a1', {
    type: 'text',
    content: 'Ringkasan ',
  });
  assert.strictEqual(afterChunk1.length, 2);
  assert.strictEqual(afterChunk1[1].id, 'a1');
  assert.strictEqual(afterChunk1[1].content, 'Ringkasan ');
  assert.strictEqual(initial.length, 1, 'Original messages array must remain unmutated');

  const snapshotMsg = afterChunk1[1];
  const afterChunk2 = applySseEventToMessages(afterChunk1, 'a1', {
    type: 'text',
    content: 'Screener MaX',
  });
  assert.strictEqual(afterChunk2[1].content, 'Ringkasan Screener MaX');
  assert.strictEqual(snapshotMsg.content, 'Ringkasan ', 'Prior message object must not be mutated');

  // Error event creates visible error message when assistant bubble doesn't exist yet
  const afterErr = applySseEventToMessages(initial, 'a2', {
    type: 'error',
    message: 'Stream terputus',
  });
  assert.strictEqual(afterErr.length, 2);
  assert.match(afterErr[1].content, /Stream terputus/);
});

test('Chat Sync: parseSseChunkLines handles split chunks and flushes trailing line without newline', () => {
  const step1 = parseSseChunkLines('', 'event: text\ndata: {"type":"text","con');
  assert.strictEqual(step1.events.length, 0);
  assert.strictEqual(step1.remainingBuffer, 'data: {"type":"text","con');

  const step2 = parseSseChunkLines(
    step1.remainingBuffer,
    'tent":"Halo"}\n\ndata: {"type":"text","content":" Dunia"}'
  );
  assert.strictEqual(step2.events.length, 1);
  assert.deepStrictEqual(step2.events[0], { type: 'text', content: 'Halo' });
  assert.strictEqual(step2.remainingBuffer, 'data: {"type":"text","content":" Dunia"}');

  // Final flush without trailing \n
  const step3 = parseSseChunkLines(step2.remainingBuffer, '', true);
  assert.strictEqual(step3.events.length, 1);
  assert.deepStrictEqual(step3.events[0], { type: 'text', content: ' Dunia' });
  assert.strictEqual(step3.remainingBuffer, '');
});

test('Chat Sync: cleanupAbortedAssistantMessage drops only empty assistant placeholders', () => {
  const emptyList: ChatMessage[] = [
    { id: 'u1', role: 'user', content: 'Halo' },
    { id: 'a1', role: 'assistant', content: '   ' },
  ];
  const cleaned = cleanupAbortedAssistantMessage(emptyList, 'a1');
  assert.strictEqual(cleaned.length, 1);
  assert.strictEqual(emptyList.length, 2);

  const partialList: ChatMessage[] = [
    { id: 'u1', role: 'user', content: 'Halo' },
    { id: 'a1', role: 'assistant', content: 'Sebagian analisa sudah masuk' },
  ];
  const kept = cleanupAbortedAssistantMessage(partialList, 'a1');
  assert.strictEqual(kept.length, 2);
});

test('Chat Sync: shouldAcceptMetaStockData rejects screener/general modes and mismatched tickers', () => {
  assert.strictEqual(
    shouldAcceptMetaStockData(
      { mode: 'screener', label: 'Screener MaX V7.30', tickers: ['ASPR', 'MANG', 'VOKS'] },
      { tickerClean: 'SRTG' },
      null
    ),
    false
  );

  assert.strictEqual(
    shouldAcceptMetaStockData(
      { mode: 'ticker', ticker: 'ASPR' },
      { tickerClean: 'SRTG' },
      'ASPR'
    ),
    false
  );

  assert.strictEqual(
    shouldAcceptMetaStockData(
      { mode: 'ticker', ticker: 'ASPR' },
      { tickerClean: 'ASPR' },
      'SRTG'
    ),
    false
  );

  assert.strictEqual(
    shouldAcceptMetaStockData(
      { mode: 'ticker', ticker: 'ASPR' },
      { tickerClean: 'ASPR' },
      'ASPR'
    ),
    true
  );

  assert.strictEqual(
    shouldAcceptMetaStockData(
      { mode: 'ticker', ticker: 'IHSG' },
      { tickerClean: '^JKSE' },
      'IHSG'
    ),
    true
  );

  assert.strictEqual(
    formatChatContextLabel({ mode: 'screener', label: 'Screener MaX V7.30', tickers: ['ASPR', 'MANG', 'VOKS'] }),
    'Screener MaX V7.30 (ASPR, MANG, VOKS)'
  );
  assert.strictEqual(formatChatContextLabel({ mode: 'ticker', ticker: 'ASPR' }), 'ASPR');
});
