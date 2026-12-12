const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/', orderController.createOrder);
router.get('/', orderController.listOrders);
router.get('/:id', orderController.getOrderById);
router.get('/:id/invoice', orderController.getOrderInvoice);
router.get('/:id/qr', orderController.getOrderQr);

module.exports = router;
