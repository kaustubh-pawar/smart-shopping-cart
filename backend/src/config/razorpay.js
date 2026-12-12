const Razorpay = require('razorpay');

let instance = null;

function isRazorpayConfigured() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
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
  if (!instance) {
    instance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return instance;
}

function getRazorpayPublicKey() {
  return process.env.RAZORPAY_KEY_ID || '';
}

module.exports = {
  isRazorpayConfigured,
  getRazorpayClient,
  getRazorpayPublicKey,
};
