const db = require('../config/database');
const { requireFields, parsePositiveInt } = require('../middleware/validate');
const barcodeService = require('../services/barcodeService');
const { AppError } = require('../utils/errors');

async function generateBarcode(req, res, next) {
  try {
    let barcodeValue = req.body?.barcode ? String(req.body.barcode).trim() : '';
    let barcodeType = req.body?.barcode_type ? String(req.body.barcode_type).trim().toUpperCase() : 'CODE128';

    if (!barcodeValue) {
      barcodeValue = barcodeService.generateInternalCode128(req.body?.prefix || 'SSC');
      barcodeType = 'CODE128';
    } else {
      const validated = barcodeService.validateBarcodeValue(barcodeValue, barcodeType);
      barcodeValue = validated.barcode;
      barcodeType = validated.barcodeType;
    }

    const svg = await barcodeService.generateBarcodeSvg(barcodeValue, barcodeType);

    res.json({
      success: true,
      data: {
        barcode: barcodeValue,
        barcode_type: barcodeType,
        svg,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getProductBarcodeImage(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.productId, 'productId');
    const rows = await db.query('SELECT * FROM products WHERE product_id = ? LIMIT 1', [productId]);
    if (!rows.length) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const product = rows[0];
    const format = String(req.query.format || 'png').toLowerCase();

    if (format === 'svg') {
      const svg = await barcodeService.generateBarcodeSvg(product.barcode, product.barcode_type);
      res.setHeader('Content-Type', 'image/svg+xml');
      return res.send(svg);
    }

    const png = await barcodeService.generateBarcodePng(product.barcode, product.barcode_type);
    res.setHeader('Content-Type', 'image/png');
    if (req.query.download === 'true') {
      res.setHeader('Content-Disposition', `attachment; filename="${product.sku}-barcode.png"`);
    }
    return res.send(png);
  } catch (err) {
    next(err);
  }
}

async function getProductBarcodeLabel(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.productId, 'productId');
    const rows = await db.query('SELECT * FROM products WHERE product_id = ? LIMIT 1', [productId]);
    if (!rows.length) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const settingRows = await db.query(
      "SELECT setting_value FROM store_settings WHERE setting_key = 'store_name' LIMIT 1"
    );
    const storeName = settingRows.length ? settingRows[0].setting_value : 'SmartCart Superstore';

    const html = await barcodeService.generatePrintableLabelHtml(rows[0], storeName);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
}

async function listInventory(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.low_stock === 'true') {
      conditions.push('p.stock_quantity <= p.low_stock_threshold');
    }
    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(p.product_name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(term, term, term);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query(
      `SELECT p.product_id, p.product_name, p.sku, p.barcode, p.price, p.gst_percent,
              p.stock_quantity, p.low_stock_threshold, p.status,
              (p.stock_quantity <= p.low_stock_threshold) AS is_low_stock,
              c.category_name, p.updated_at
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       ${where}
       ORDER BY is_low_stock DESC, p.stock_quantity ASC, p.product_name ASC`,
      params
    );

    res.json({
      success: true,
      data: {
        inventory: rows,
        low_stock_count: rows.filter((r) => Boolean(r.is_low_stock)).length,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function adjustInventory(req, res, next) {
  try {
    requireFields(req.body, ['product_id', 'change_type', 'quantity_changed', 'reason']);

    const productId = parsePositiveInt(req.body.product_id, 'product_id');
    const changeType = String(req.body.change_type).trim().toUpperCase();
    const validTypes = ['RESTOCK', 'ADJUSTMENT', 'RETURN'];
    if (!validTypes.includes(changeType)) {
      throw new AppError(
        `change_type must be one of: ${validTypes.join(', ')}`,
        400,
        'VALIDATION_ERROR'
      );
    }

    const quantityChanged = Number(req.body.quantity_changed);
    if (!Number.isInteger(quantityChanged) || quantityChanged === 0) {
      throw new AppError('quantity_changed must be a non-zero integer', 400, 'VALIDATION_ERROR');
    }

    if ((changeType === 'RESTOCK' || changeType === 'RETURN') && quantityChanged < 0) {
      throw new AppError(`${changeType} quantity_changed must be positive`, 400, 'VALIDATION_ERROR');
    }

    const reason = String(req.body.reason).trim();

    const updated = await db.withTransaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT product_id, product_name, stock_quantity FROM products WHERE product_id = ? FOR UPDATE',
        [productId]
      );
      if (!rows.length) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      const prevQty = Number(rows[0].stock_quantity);
      const newQty = prevQty + quantityChanged;
      if (newQty < 0) {
        throw new AppError(
          `Adjustment would result in negative stock (${newQty}). Current stock: ${prevQty}`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      await conn.execute(
        'UPDATE products SET stock_quantity = ? WHERE product_id = ?',
        [newQty, productId]
      );

      await conn.execute(
        `INSERT INTO inventory_logs
         (product_id, staff_id, change_type, quantity_changed, previous_quantity, new_quantity, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [productId, req.user.user_id, changeType, quantityChanged, prevQty, newQty, reason]
      );

      return {
        product_id: productId,
        product_name: rows[0].product_name,
        previous_quantity: prevQty,
        quantity_changed: quantityChanged,
        new_quantity: newQty,
      };
    });

    res.json({
      success: true,
      message: 'Inventory adjusted successfully',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function getInventoryLogs(req, res, next) {
  try {
    const params = [];
    let where = '';
    if (req.query.product_id) {
      where = 'WHERE il.product_id = ?';
      params.push(parsePositiveInt(req.query.product_id, 'product_id'));
    }

    const limit = Math.min(Number(req.query.limit || 100), 500);
    const rows = await db.query(
      `SELECT il.*, p.product_name, p.sku, u.full_name AS staff_name, u.staff_code
       FROM inventory_logs il
       JOIN products p ON p.product_id = il.product_id
       LEFT JOIN users u ON u.user_id = il.staff_id
       ${where}
       ORDER BY il.created_at DESC, il.log_id DESC
       LIMIT ${Number.isInteger(limit) && limit > 0 ? limit : 100}`,
      params
    );

    res.json({
      success: true,
      data: { logs: rows },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  generateBarcode,
  getProductBarcodeImage,
  getProductBarcodeLabel,
  listInventory,
  adjustInventory,
  getInventoryLogs,
};
