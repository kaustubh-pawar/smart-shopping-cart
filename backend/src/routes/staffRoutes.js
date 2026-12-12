const express = require('express');
const staffController = require('../controllers/staffController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorize('staff', 'admin'));

router.get('/dashboard', staffController.getDashboard);
router.get('/products', staffController.getProducts);
router.get('/orders', staffController.getOrders);
router.post('/verify-qr', staffController.verifyQr);
router.get('/exit-history', staffController.getExitHistory);

module.exports = router;
