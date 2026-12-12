const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', productController.listCategories);
router.post('/', authenticate, authorize('admin'), productController.createCategory);
router.put('/:id', authenticate, authorize('admin'), productController.updateCategory);

module.exports = router;
