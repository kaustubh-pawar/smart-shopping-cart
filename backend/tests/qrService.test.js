const test = require('node:test');
const assert = require('node:assert/strict');

process.env.QR_SECRET = 'test_qr_hmac_secret_for_unit_tests_123456';

const qrService = require('../src/services/qrService');

test('createQrTokenForOrder produces verifiable HMAC-signed opaque token without PII', () => {
  const { qrPayload, qrTokenHash, expiresAt } = qrService.createQrTokenForOrder(42, 15);
  assert.ok(qrPayload.startsWith('SSC1.42.'));
  assert.equal(qrTokenHash.length, 64);
  assert.ok(expiresAt.getTime() > Date.now());

  const check = qrService.verifyQrSignature(qrPayload);
  assert.equal(check.valid, true);
  assert.equal(check.orderId, 42);
  assert.equal(check.tokenHash, qrTokenHash);
});

test('verifyQrSignature rejects tampered or malformed QR payloads', () => {
  const { qrPayload } = qrService.createQrTokenForOrder(42, 15);
  const tampered = qrPayload.replace('SSC1.42.', 'SSC1.99.');

  assert.equal(qrService.verifyQrSignature(tampered).valid, false);
  assert.equal(qrService.verifyQrSignature('invalid-token').valid, false);
  assert.equal(qrService.verifyQrSignature('').valid, false);
});
