const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Optional auth helper so staff/admin can pass token to view inactive items if desired
function optionalAuth(req, res, next) {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return authenticate(req, res, next);
  }
  return next();
}

router.get('/', optionalAuth, productController.listProducts);
router.get('/barcode/:barcode', productController.getProductByBarcode);
router.get('/:id', productController.getProductById);

router.post('/', authenticate, authorize('staff', 'admin'), productController.createProduct);
router.put('/:id', authenticate, authorize('staff', 'admin'), productController.updateProduct);
router.delete('/:id', authenticate, authorize('staff', 'admin'), productController.deleteProduct);

module.exports = router;
