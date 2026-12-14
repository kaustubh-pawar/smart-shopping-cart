const Razorpay = require('razorpay');

let instance = null;
let cachedSignature = '';

function cleanEnvValue(value) {
  return String(value || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function getRazorpayCredentials() {
  return {
    keyId: cleanEnvValue(process.env.RAZORPAY_KEY_ID),
    keySecret: cleanEnvValue(process.env.RAZORPAY_KEY_SECRET),
  };
}

function isRazorpayConfigured() {
  const { keyId, keySecret } = getRazorpayCredentials();
  return (
    Boolean(keyId) &&
    Boolean(keySecret) &&
    !keyId.includes('placeholder') &&
    !keyId.includes('YOUR_') &&
    !keySecret.includes('placeholder') &&
    !keySecret.includes('YOUR_')
  );
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    return null;
  }
  const { keyId, keySecret } = getRazorpayCredentials();
  const signature = `${keyId}:${keySecret}`;
  if (!instance || cachedSignature !== signature) {
    instance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
    cachedSignature = signature;
  }
  return instance;
}

function getRazorpayPublicKey() {
  return getRazorpayCredentials().keyId;
}

module.exports = {
  cleanEnvValue,
  getRazorpayCredentials,
  isRazorpayConfigured,
  getRazorpayClient,
  getRazorpayPublicKey,
};
