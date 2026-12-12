const express = require('express');
const ctrl = require('../controllers/barcodeInventoryController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.post('/generate', authenticate, authorize('staff', 'admin'), ctrl.generateBarcode);
router.get('/:productId', ctrl.getProductBarcodeImage);
router.get('/:productId/label', ctrl.getProductBarcodeLabel);

module.exports = router;
