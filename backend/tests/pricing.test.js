const test = require('node:test');
const assert = require('node:assert/strict');
const { toPaise, fromPaise, calculateOrderTotals } = require('../src/utils/pricing');

test('toPaise and fromPaise handle decimal precision cleanly', () => {
  assert.equal(toPaise(19.99), 1999);
  assert.equal(toPaise('120.50'), 12050);
  assert.equal(fromPaise(1999), 19.99);
  assert.equal(fromPaise(0), 0);
});

test('calculateOrderTotals computes exact subtotal, GST tax, and grand total', () => {
  const result = calculateOrderTotals([
    { product_id: 1, price: '120.00', gst_percent: '12.00', quantity: 2 }, // 240 + 28.80 = 268.80
    { product_id: 2, price: '65.00', gst_percent: '18.00', quantity: 1 },  // 65 + 11.70 = 76.70
  ]);

  assert.equal(result.subtotal, 305);
  assert.equal(result.tax_amount, 40.5);
  assert.equal(result.grand_total, 345.5);
  assert.equal(result.grand_total_paise, 34550);
  assert.equal(result.items[0].tax_amount, 28.8);
  assert.equal(result.items[0].line_total, 268.8);
});
