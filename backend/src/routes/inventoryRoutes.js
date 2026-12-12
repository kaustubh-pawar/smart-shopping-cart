const express = require('express');
const ctrl = require('../controllers/barcodeInventoryController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorize('staff', 'admin'));

router.get('/', ctrl.listInventory);
router.post('/adjust', ctrl.adjustInventory);
router.get('/logs', ctrl.getInventoryLogs);

module.exports = router;
