const test = require('node:test');
const assert = require('node:assert/strict');

const razorpayConfig = require('../src/config/razorpay');
const paymentService = require('../src/services/paymentService');
const { AppError } = require('../src/utils/errors');

test('cleanEnvValue trims whitespace and quotes from Razorpay credentials', () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  try {
    process.env.RAZORPAY_KEY_ID = '  "rzp_test_clean123"  ';
    process.env.RAZORPAY_KEY_SECRET = "  'secret_clean_456' ";

    assert.equal(razorpayConfig.isRazorpayConfigured(), true);
    assert.equal(razorpayConfig.getRazorpayPublicKey(), 'rzp_test_clean123');
    assert.deepEqual(razorpayConfig.getRazorpayCredentials(), {
      keyId: 'rzp_test_clean123',
      keySecret: 'secret_clean_456',
    });
  } finally {
    if (prevId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevId;
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
  }
});

test('toRazorpayGatewayError converts Razorpay auth error object to AppError', () => {
  const err = paymentService.toRazorpayGatewayError(
    {
      statusCode: 401,
      error: {
        code: 'BAD_REQUEST_ERROR',
        description: 'Authentication failed',
      },
    },
    'create payment order'
  );

  assert.ok(err instanceof AppError);
  assert.equal(err.statusCode, 502);
  assert.equal(err.code, 'RAZORPAY_AUTH_FAILED');
  assert.match(err.message, /Razorpay authentication failed/);
});

test('toRazorpayGatewayError handles Razorpay SDK TypeError when response is undefined', () => {
  const err = paymentService.toRazorpayGatewayError(
    new TypeError("Cannot read properties of undefined (reading 'status')"),
    'create payment order'
  );

  assert.ok(err instanceof AppError);
  assert.equal(err.statusCode, 502);
  assert.equal(err.code, 'RAZORPAY_GATEWAY_ERROR');
  assert.match(err.message, /Unable to reach Razorpay payment gateway/);
});
