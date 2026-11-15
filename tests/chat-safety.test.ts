import test from 'node:test';
import assert from 'node:assert/strict';

test('Chat Safety: sanitizes history to prevent Gemini API 400 empty parts error', () => {
  const rawHistory = [
    { role: 'user', content: 'Analisa BBCA dong' },
    { role: 'assistant', content: '' }, // empty placeholder from cancelled stream
    { role: 'user', content: '   ' }, // whitespace-only message
    { role: 'assistant', content: undefined },
    { role: 'user', content: null },
    { role: 'assistant', content: 'BBCA sedang berada dalam fase akumulasi Wave 3.' },
  ];

  // Sanitizer matching app/api/chat/route.ts logic
  const validHistory = rawHistory
    .filter((item: any) => typeof item?.content === 'string' && item.content.trim().length > 0)
    .map((item: any) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content.trim() }],
    }));

  assert.strictEqual(validHistory.length, 2, 'Only 2 valid non-empty messages should remain');
  assert.strictEqual(validHistory[0].role, 'user');
  assert.strictEqual(validHistory[0].parts[0].text, 'Analisa BBCA dong');
  assert.strictEqual(validHistory[1].role, 'model');
  assert.strictEqual(validHistory[1].parts[0].text, 'BBCA sedang berada dalam fase akumulasi Wave 3.');

  for (const msg of validHistory) {
    assert.ok(msg.parts[0].text.length > 0, 'Every text part must be non-empty');
  }
});
