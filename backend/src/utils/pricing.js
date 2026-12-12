/**
 * Exact currency arithmetic helpers (working in integer paise to prevent
 * IEEE-754 floating-point drift on DECIMAL(10,2) values).
 */

function toPaise(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(numeric * 100);
}

function fromPaise(paise) {
  return Number((paise / 100).toFixed(2));
}

function roundMoney(amount) {
  return fromPaise(toPaise(amount));
}

/**
 * Calculates subtotal, tax, and grand total for a list of line items
 * using authoritative DB unit prices and gst_percent values.
 * @param {Array<{price: number|string, gst_percent: number|string, quantity: number}>} items
 */
function calculateOrderTotals(items) {
  let subtotalPaise = 0;
  let taxPaise = 0;

  const normalizedItems = items.map((item) => {
    const qty = Number(item.quantity);
    const unitPaise = toPaise(item.price);
    const gstPercent = Number(item.gst_percent || 0);

    const lineSubtotalPaise = unitPaise * qty;
    const lineTaxPaise = Math.round((lineSubtotalPaise * gstPercent) / 100);
    const lineTotalPaise = lineSubtotalPaise + lineTaxPaise;

    subtotalPaise += lineSubtotalPaise;
    taxPaise += lineTaxPaise;

    return {
      ...item,
      quantity: qty,
      unit_price: fromPaise(unitPaise),
      gst_percent: Number(gstPercent.toFixed(2)),
      line_subtotal: fromPaise(lineSubtotalPaise),
      tax_amount: fromPaise(lineTaxPaise),
      line_total: fromPaise(lineTotalPaise),
    };
  });

  const grandTotalPaise = subtotalPaise + taxPaise;

  return {
    items: normalizedItems,
    subtotal: fromPaise(subtotalPaise),
    tax_amount: fromPaise(taxPaise),
    grand_total: fromPaise(grandTotalPaise),
    grand_total_paise: grandTotalPaise,
  };
}

module.exports = {
  toPaise,
  fromPaise,
  roundMoney,
  calculateOrderTotals,
};
