const { requireFields, parsePositiveInt } = require('../middleware/validate');
const paymentService = require('../services/paymentService');

async function createPayment(req, res, next) {
  try {
    requireFields(req.body, ['order_id']);
    const orderId = parsePositiveInt(req.body.order_id, 'order_id');
    const data = await paymentService.createPaymentOrder(orderId, req.user.user_id);

    res.status(201).json({
      success: true,
      message: 'Payment order created',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function verifyPayment(req, res, next) {
  try {
    requireFields(req.body, [
      'order_id',
      'razorpay_order_id',
      'razorpay_payment_id',
      'razorpay_signature',
    ]);

    const orderId = parsePositiveInt(req.body.order_id, 'order_id');
    const result = await paymentService.verifyPayment({
      orderId,
      userId: req.user.user_id,
      razorpayOrderId: String(req.body.razorpay_order_id).trim(),
      razorpayPaymentId: String(req.body.razorpay_payment_id).trim(),
      razorpaySignature: String(req.body.razorpay_signature).trim(),
    });

    res.json({
      success: true,
      message: result.already_processed
        ? 'Payment was already verified'
        : 'Payment verified, inventory updated, and exit QR generated',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function webhook(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body || {}));

    const result = await paymentService.handleWebhook(rawBody, signature);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function devSimulate(req, res, next) {
  try {
    requireFields(req.body, ['order_id', 'razorpay_order_id']);
    const orderId = parsePositiveInt(req.body.order_id, 'order_id');
    const result = await paymentService.devSimulatePayment({
      orderId,
      userId: req.user.user_id,
      razorpayOrderId: String(req.body.razorpay_order_id).trim(),
    });

    res.json({
      success: true,
      message: 'Simulated dev payment verified, inventory updated, and exit QR generated',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createPayment,
  verifyPayment,
  devSimulate,
  webhook,
};
