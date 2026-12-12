const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.post('/create', authenticate, paymentLimiter, paymentController.createPayment);
router.post('/verify', authenticate, paymentLimiter, paymentController.verifyPayment);
router.post('/dev-simulate', authenticate, paymentLimiter, paymentController.devSimulate);
// Webhook uses raw body configured in app.js
router.post('/webhook', paymentController.webhook);

module.exports = router;
