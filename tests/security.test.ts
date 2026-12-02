import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidIdxTickerInput,
  sanitizeTickerInput,
  isSafeTickerPathSegment,
  parseAndValidateOcrImage,
  checkRateLimit,
  resetRateLimitStore,
  toSafePublicErrorMessage,
} from '../lib/security';

test('Security: ticker validator accepts valid IDX tickers/indices and blocks traversal/XSS payloads', () => {
  assert.strictEqual(isValidIdxTickerInput('BBCA'), true);
  assert.strictEqual(isValidIdxTickerInput('bbca.jk'), true);
  assert.strictEqual(isValidIdxTickerInput('^JKSE'), true);
  assert.strictEqual(isValidIdxTickerInput('IHSG'), true);
  assert.strictEqual(isValidIdxTickerInput('JKSE'), true);

  assert.strictEqual(isValidIdxTickerInput('../../screener?limit=1'), false);
  assert.strictEqual(isValidIdxTickerInput('BBCA/admin'), false);
  assert.strictEqual(isValidIdxTickerInput('</script><img src=x>'), false);
  assert.strictEqual(isValidIdxTickerInput(''), false);

  assert.strictEqual(isSafeTickerPathSegment('BBCA'), true);
  assert.strictEqual(isSafeTickerPathSegment('../x'), false);
  assert.strictEqual(sanitizeTickerInput('  </script>bbca?  '), 'SCRIPTBBCA');
});

test('Security: OCR image validator enforces raster MIME allowlist and size bounds', () => {
  const validPng = parseAndValidateOcrImage('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
  assert.strictEqual(validPng.ok, true);
  if (validPng.ok) {
    assert.strictEqual(validPng.mimeType, 'image/png');
  }

  const validJpg = parseAndValidateOcrImage('data:image/jpg;base64,/9j/4AAQSkZJRg==');
  assert.strictEqual(validJpg.ok, true);
  if (validJpg.ok) {
    assert.strictEqual(validJpg.mimeType, 'image/jpeg');
  }

  const svgRejected = parseAndValidateOcrImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');
  assert.strictEqual(svgRejected.ok, false);

  const nonBase64Rejected = parseAndValidateOcrImage('data:image/png,<script>alert(1)</script>');
  assert.strictEqual(nonBase64Rejected.ok, false);

  const oversizedRejected = parseAndValidateOcrImage(
    'data:image/png;base64,AAAA',
    2
  );
  assert.strictEqual(oversizedRejected.ok, false);
});

test('Security: rate limiter blocks after limit within window and resets after window expires', () => {
  resetRateLimitStore();
  const baseTime = 1_000_000;

  assert.strictEqual(checkRateLimit('test-ip', 2, 10_000, baseTime).allowed, true);
  assert.strictEqual(checkRateLimit('test-ip', 2, 10_000, baseTime + 100).allowed, true);
  const blocked = checkRateLimit('test-ip', 2, 10_000, baseTime + 200);
  assert.strictEqual(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const resetAfterWindow = checkRateLimit('test-ip', 2, 10_000, baseTime + 10_500);
  assert.strictEqual(resetAfterWindow.allowed, true);
});

test('Security: toSafePublicErrorMessage scrubs internal secrets and raw upstream error strings', () => {
  const keyMsg = toSafePublicErrorMessage(
    new Error('GEMINI_API_KEY AIzaSySecret12345 missing in .env.local'),
    'Fallback'
  );
  assert.ok(!keyMsg.includes('GEMINI_API_KEY'));
  assert.ok(!keyMsg.includes('AIza'));
  assert.ok(!keyMsg.includes('.env.local'));

  const unknownMsg = toSafePublicErrorMessage(
    new Error('connect ECONNREFUSED 10.0.0.1:5432'),
    'Gagal mengambil data pasar saham.'
  );
  assert.strictEqual(unknownMsg, 'Gagal mengambil data pasar saham.');
});
