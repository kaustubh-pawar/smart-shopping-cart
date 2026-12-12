const db = require('../config/database');
const { parsePositiveInt } = require('../middleware/validate');
const { calculateOrderTotals } = require('../utils/pricing');
const { AppError } = require('../utils/errors');

async function ensureUserCart(userId) {
  const existing = await db.query('SELECT cart_id FROM carts WHERE user_id = ? LIMIT 1', [userId]);
  if (existing.length) return existing[0].cart_id;

  const inserted = await db.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
  return inserted.insertId;
}

async function fetchCartResponse(userId) {
  const cartId = await ensureUserCart(userId);
  const rows = await db.query(
    `SELECT ci.cart_item_id, ci.quantity,
            p.product_id, p.product_name, p.sku, p.barcode, p.price,
            p.gst_percent, p.stock_quantity, p.image_url, p.status,
            c.category_name
     FROM cart_items ci
     JOIN products p ON p.product_id = ci.product_id
     JOIN categories c ON c.category_id = p.category_id
     WHERE ci.cart_id = ?
     ORDER BY ci.cart_item_id ASC`,
    [cartId]
  );

  const totals = calculateOrderTotals(rows);

  return {
    cart_id: cartId,
    items: totals.items,
    item_count: totals.items.reduce((acc, item) => acc + item.quantity, 0),
    subtotal: totals.subtotal,
    tax_amount: totals.tax_amount,
    grand_total: totals.grand_total,
  };
}

async function getCart(req, res, next) {
  try {
    const cart = await fetchCartResponse(req.user.user_id);
    res.json({ success: true, data: { cart } });
  } catch (err) {
    next(err);
  }
}

async function addCartItem(req, res, next) {
  try {
    const quantity = req.body.quantity !== undefined ? parsePositiveInt(req.body.quantity, 'quantity') : 1;
    let productRow = null;

    if (req.body.product_id !== undefined) {
      const productId = parsePositiveInt(req.body.product_id, 'product_id');
      const rows = await db.query('SELECT * FROM products WHERE product_id = ? LIMIT 1', [productId]);
      productRow = rows[0] || null;
    } else if (req.body.barcode) {
      const barcode = String(req.body.barcode).trim();
      const rows = await db.query('SELECT * FROM products WHERE barcode = ? LIMIT 1', [barcode]);
      productRow = rows[0] || null;
    } else {
      throw new AppError('Provide either product_id or barcode', 400, 'VALIDATION_ERROR');
    }

    if (!productRow || productRow.status !== 'active') {
      throw new AppError('Product not found or inactive', 404, 'PRODUCT_NOT_FOUND');
    }

    const cartId = await ensureUserCart(req.user.user_id);
    const existingItem = await db.query(
      'SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? LIMIT 1',
      [cartId, productRow.product_id]
    );

    const newQuantity = existingItem.length ? existingItem[0].quantity + quantity : quantity;
    if (newQuantity > productRow.stock_quantity) {
      throw new AppError(
        `Only ${productRow.stock_quantity} unit(s) of "${productRow.product_name}" in stock`,
        409,
        'INSUFFICIENT_STOCK'
      );
    }

    if (existingItem.length) {
      await db.query(
        'UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?',
        [newQuantity, existingItem[0].cart_item_id]
      );
    } else {
      await db.query(
        'INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)',
        [cartId, productRow.product_id, newQuantity]
      );
    }

    const cart = await fetchCartResponse(req.user.user_id);
    res.status(201).json({
      success: true,
      message: `Added ${productRow.product_name} to cart`,
      data: { cart },
    });
  } catch (err) {
    next(err);
  }
}

async function updateCartItem(req, res, next) {
  try {
    const cartItemId = parsePositiveInt(req.params.id, 'cart_item_id');
    const qtyNum = Number(req.body.quantity);
    if (!Number.isInteger(qtyNum) || qtyNum < 0) {
      throw new AppError('quantity must be a non-negative integer', 400, 'VALIDATION_ERROR');
    }

    const rows = await db.query(
      `SELECT ci.cart_item_id, ci.product_id, p.product_name, p.stock_quantity, p.status
       FROM cart_items ci
       JOIN carts c ON c.cart_id = ci.cart_id
       JOIN products p ON p.product_id = ci.product_id
       WHERE ci.cart_item_id = ? AND c.user_id = ?
       LIMIT 1`,
      [cartItemId, req.user.user_id]
    );

    if (!rows.length) {
      throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    }

    if (qtyNum === 0) {
      await db.query('DELETE FROM cart_items WHERE cart_item_id = ?', [cartItemId]);
    } else {
      const item = rows[0];
      if (item.status !== 'active') {
        throw new AppError('Product is no longer active', 409, 'PRODUCT_UNAVAILABLE');
      }
      if (qtyNum > item.stock_quantity) {
        throw new AppError(
          `Only ${item.stock_quantity} unit(s) of "${item.product_name}" available`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }
      await db.query('UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?', [qtyNum, cartItemId]);
    }

    const cart = await fetchCartResponse(req.user.user_id);
    res.json({
      success: true,
      message: 'Cart updated',
      data: { cart },
    });
  } catch (err) {
    next(err);
  }
}

async function removeCartItem(req, res, next) {
  try {
    const cartItemId = parsePositiveInt(req.params.id, 'cart_item_id');
    const result = await db.query(
      `DELETE ci FROM cart_items ci
       JOIN carts c ON c.cart_id = ci.cart_id
       WHERE ci.cart_item_id = ? AND c.user_id = ?`,
      [cartItemId, req.user.user_id]
    );

    if (result.affectedRows === 0) {
      throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    }

    const cart = await fetchCartResponse(req.user.user_id);
    res.json({
      success: true,
      message: 'Item removed from cart',
      data: { cart },
    });
  } catch (err) {
    next(err);
  }
}

async function clearCart(req, res, next) {
  try {
    await db.query(
      `DELETE ci FROM cart_items ci
       JOIN carts c ON c.cart_id = ci.cart_id
       WHERE c.user_id = ?`,
      [req.user.user_id]
    );
    const cart = await fetchCartResponse(req.user.user_id);
    res.json({
      success: true,
      message: 'Cart cleared',
      data: { cart },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
};
