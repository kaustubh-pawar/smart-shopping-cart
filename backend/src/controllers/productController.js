const db = require('../config/database');
const {
  requireFields,
  parsePositiveInt,
  parseNonNegativeNumber,
} = require('../middleware/validate');
const barcodeService = require('../services/barcodeService');
const { AppError } = require('../utils/errors');

async function listProducts(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.status) {
      conditions.push('p.status = ?');
      params.push(req.query.status);
    } else if (!req.user || req.user.role === 'customer') {
      conditions.push("p.status = 'active'");
    }

    if (req.query.category_id) {
      conditions.push('p.category_id = ?');
      params.push(parsePositiveInt(req.query.category_id, 'category_id'));
    }

    if (req.query.low_stock === 'true') {
      conditions.push('p.stock_quantity <= p.low_stock_threshold');
    }

    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(p.product_name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(term, term, term);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query(
      `SELECT p.*, c.category_name
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       ${whereClause}
       ORDER BY p.product_id DESC`,
      params
    );

    res.json({
      success: true,
      data: { products: rows, count: rows.length },
    });
  } catch (err) {
    next(err);
  }
}

async function getProductByBarcode(req, res, next) {
  try {
    const barcode = String(req.params.barcode || '').trim();
    if (!barcode) {
      throw new AppError('Barcode parameter is required', 400, 'VALIDATION_ERROR');
    }

    const rows = await db.query(
      `SELECT p.*, c.category_name
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       WHERE p.barcode = ? AND p.status = 'active'
       LIMIT 1`,
      [barcode]
    );

    if (!rows.length) {
      throw new AppError(`No active product found for barcode "${barcode}"`, 404, 'PRODUCT_NOT_FOUND');
    }

    res.json({
      success: true,
      data: { product: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function getProductById(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.id, 'product_id');
    const rows = await db.query(
      `SELECT p.*, c.category_name
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       WHERE p.product_id = ?
       LIMIT 1`,
      [productId]
    );

    if (!rows.length) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    res.json({
      success: true,
      data: { product: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    requireFields(req.body, ['product_name', 'category_id', 'price']);

    const productName = String(req.body.product_name).trim();
    const description = req.body.description ? String(req.body.description).trim() : null;
    const categoryId = parsePositiveInt(req.body.category_id, 'category_id');
    const price = parseNonNegativeNumber(req.body.price, 'price');
    const gstPercent = parseNonNegativeNumber(req.body.gst_percent ?? 0, 'gst_percent');
    if (gstPercent > 100) {
      throw new AppError('gst_percent cannot exceed 100', 400, 'VALIDATION_ERROR');
    }

    const stockQty = Math.trunc(parseNonNegativeNumber(req.body.stock_quantity ?? 0, 'stock_quantity'));
    const lowStockThreshold = Math.trunc(
      parseNonNegativeNumber(req.body.low_stock_threshold ?? 10, 'low_stock_threshold')
    );

    let sku = req.body.sku ? String(req.body.sku).trim() : '';
    let barcode = req.body.barcode ? String(req.body.barcode).trim() : '';
    let barcodeType = req.body.barcode_type ? String(req.body.barcode_type).trim().toUpperCase() : 'CODE128';

    if (!barcode || req.body.generate_internal_barcode) {
      const generated = barcodeService.generateInternalCode128('SSC');
      barcode = generated;
      barcodeType = 'CODE128';
      if (!sku) sku = generated;
    } else {
      const validated = barcodeService.validateBarcodeValue(barcode, barcodeType);
      barcode = validated.barcode;
      barcodeType = validated.barcodeType;
      if (!sku) sku = barcode;
    }

    const categoryRows = await db.query(
      'SELECT category_id FROM categories WHERE category_id = ? LIMIT 1',
      [categoryId]
    );
    if (!categoryRows.length) {
      throw new AppError('Selected category does not exist', 404, 'CATEGORY_NOT_FOUND');
    }

    const dupRows = await db.query(
      'SELECT product_id, sku, barcode FROM products WHERE sku = ? OR barcode = ? LIMIT 1',
      [sku, barcode]
    );
    if (dupRows.length) {
      throw new AppError('A product with this SKU or barcode already exists', 409, 'DUPLICATE_BARCODE');
    }

    const createdProduct = await db.withTransaction(async (conn) => {
      const [insertRes] = await conn.execute(
        `INSERT INTO products
         (product_name, description, sku, barcode, barcode_type, category_id, price, gst_percent, stock_quantity, low_stock_threshold, image_url, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          productName,
          description,
          sku,
          barcode,
          barcodeType,
          categoryId,
          price.toFixed(2),
          gstPercent.toFixed(2),
          stockQty,
          lowStockThreshold,
          req.body.image_url ? String(req.body.image_url).trim() : null,
        ]
      );

      const newProductId = insertRes.insertId;

      if (stockQty > 0) {
        await conn.execute(
          `INSERT INTO inventory_logs
           (product_id, staff_id, change_type, quantity_changed, previous_quantity, new_quantity, reason)
           VALUES (?, ?, 'INITIAL', ?, 0, ?, 'Initial stock on product creation')`,
          [newProductId, req.user.user_id, stockQty, stockQty]
        );
      }

      const [rows] = await conn.execute(
        `SELECT p.*, c.category_name
         FROM products p
         JOIN categories c ON c.category_id = p.category_id
         WHERE p.product_id = ?`,
        [newProductId]
      );
      return rows[0];
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { product: createdProduct },
    });
  } catch (err) {
    next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.id, 'product_id');

    const updated = await db.withTransaction(async (conn) => {
      const [existingRows] = await conn.execute(
        'SELECT * FROM products WHERE product_id = ? FOR UPDATE',
        [productId]
      );
      if (!existingRows.length) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      const current = existingRows[0];
      const productName = req.body.product_name !== undefined
        ? String(req.body.product_name).trim()
        : current.product_name;
      if (!productName) {
        throw new AppError('product_name cannot be empty', 400, 'VALIDATION_ERROR');
      }

      const description = req.body.description !== undefined
        ? (req.body.description ? String(req.body.description).trim() : null)
        : current.description;
      const categoryId = req.body.category_id !== undefined
        ? parsePositiveInt(req.body.category_id, 'category_id')
        : current.category_id;
      const price = req.body.price !== undefined
        ? parseNonNegativeNumber(req.body.price, 'price')
        : Number(current.price);
      const gstPercent = req.body.gst_percent !== undefined
        ? parseNonNegativeNumber(req.body.gst_percent, 'gst_percent')
        : Number(current.gst_percent);
      if (gstPercent > 100) {
        throw new AppError('gst_percent cannot exceed 100', 400, 'VALIDATION_ERROR');
      }

      const lowStockThreshold = req.body.low_stock_threshold !== undefined
        ? Math.trunc(parseNonNegativeNumber(req.body.low_stock_threshold, 'low_stock_threshold'))
        : current.low_stock_threshold;
      const status = req.body.status !== undefined
        ? String(req.body.status).trim()
        : current.status;
      if (!['active', 'inactive'].includes(status)) {
        throw new AppError('status must be active or inactive', 400, 'VALIDATION_ERROR');
      }

      let barcode = current.barcode;
      let barcodeType = current.barcode_type;
      if (req.body.barcode !== undefined || req.body.barcode_type !== undefined) {
        const validated = barcodeService.validateBarcodeValue(
          req.body.barcode ?? current.barcode,
          req.body.barcode_type ?? current.barcode_type
        );
        barcode = validated.barcode;
        barcodeType = validated.barcodeType;
      }
      const sku = req.body.sku !== undefined ? String(req.body.sku).trim() : current.sku;

      await conn.execute(
        `UPDATE products
         SET product_name = ?, description = ?, sku = ?, barcode = ?, barcode_type = ?,
             category_id = ?, price = ?, gst_percent = ?, low_stock_threshold = ?,
             image_url = ?, status = ?
         WHERE product_id = ?`,
        [
          productName,
          description,
          sku,
          barcode,
          barcodeType,
          categoryId,
          price.toFixed(2),
          gstPercent.toFixed(2),
          lowStockThreshold,
          req.body.image_url !== undefined ? req.body.image_url : current.image_url,
          status,
          productId,
        ]
      );

      const [rows] = await conn.execute(
        `SELECT p.*, c.category_name
         FROM products p
         JOIN categories c ON c.category_id = p.category_id
         WHERE p.product_id = ?`,
        [productId]
      );
      return rows[0];
    });

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: { product: updated },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.id, 'product_id');
    const rows = await db.query('SELECT product_id FROM products WHERE product_id = ? LIMIT 1', [productId]);
    if (!rows.length) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    await db.query("UPDATE products SET status = 'inactive' WHERE product_id = ?", [productId]);

    res.json({
      success: true,
      message: 'Product deactivated successfully',
    });
  } catch (err) {
    next(err);
  }
}

async function listCategories(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT c.*, COUNT(p.product_id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.category_id AND p.status = 'active'
       GROUP BY c.category_id
       ORDER BY c.category_name ASC`
    );
    res.json({
      success: true,
      data: { categories: rows },
    });
  } catch (err) {
    next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    requireFields(req.body, ['category_name']);
    const name = String(req.body.category_name).trim();
    const description = req.body.description ? String(req.body.description).trim() : null;

    const result = await db.query(
      "INSERT INTO categories (category_name, description, status) VALUES (?, ?, 'active')",
      [name, description]
    );
    const rows = await db.query('SELECT * FROM categories WHERE category_id = ?', [result.insertId]);

    res.status(201).json({
      success: true,
      message: 'Category created',
      data: { category: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    const categoryId = parsePositiveInt(req.params.id, 'category_id');
    const existing = await db.query('SELECT * FROM categories WHERE category_id = ?', [categoryId]);
    if (!existing.length) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    const curr = existing[0];
    const name = req.body.category_name !== undefined ? String(req.body.category_name).trim() : curr.category_name;
    const description = req.body.description !== undefined ? req.body.description : curr.description;
    const status = req.body.status !== undefined ? req.body.status : curr.status;

    await db.query(
      'UPDATE categories SET category_name = ?, description = ?, status = ? WHERE category_id = ?',
      [name, description, status, categoryId]
    );

    const rows = await db.query('SELECT * FROM categories WHERE category_id = ?', [categoryId]);
    res.json({
      success: true,
      message: 'Category updated',
      data: { category: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProducts,
  getProductByBarcode,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  listCategories,
  createCategory,
  updateCategory,
};
