const crypto = require('node:crypto');
const bwipjs = require('bwip-js');
const { AppError } = require('../utils/errors');

const BWIP_SYMBOLOGY_MAP = {
  EAN13: 'ean13',
  UPCA: 'upca',
  CODE128: 'code128',
};

function computeEan13CheckDigit(twelveDigits) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

function computeUpcaCheckDigit(elevenDigits) {
  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i += 1) {
    const digit = Number(elevenDigits[i]);
    if (i % 2 === 0) oddSum += digit;
    else evenSum += digit;
  }
  const total = oddSum * 3 + evenSum;
  return (10 - (total % 10)) % 10;
}

function validateBarcodeValue(barcode, barcodeType = 'CODE128') {
  const clean = String(barcode || '').trim();
  if (!clean) {
    throw new AppError('Barcode value is required', 400, 'VALIDATION_ERROR');
  }

  const type = String(barcodeType || 'CODE128').toUpperCase();
  if (!BWIP_SYMBOLOGY_MAP[type]) {
    throw new AppError('Unsupported barcode type. Use EAN13, UPCA, or CODE128', 400, 'VALIDATION_ERROR');
  }

  if (type === 'EAN13') {
    if (!/^\d{13}$/.test(clean)) {
      throw new AppError('EAN-13 barcode must be exactly 13 digits', 400, 'INVALID_BARCODE');
    }
    const expected = computeEan13CheckDigit(clean.slice(0, 12));
    if (Number(clean[12]) !== expected) {
      throw new AppError('Invalid EAN-13 check digit', 400, 'INVALID_BARCODE');
    }
  } else if (type === 'UPCA') {
    if (!/^\d{12}$/.test(clean)) {
      throw new AppError('UPC-A barcode must be exactly 12 digits', 400, 'INVALID_BARCODE');
    }
    const expected = computeUpcaCheckDigit(clean.slice(0, 11));
    if (Number(clean[11]) !== expected) {
      throw new AppError('Invalid UPC-A check digit', 400, 'INVALID_BARCODE');
    }
  } else if (type === 'CODE128') {
    if (clean.length < 3 || clean.length > 64 || !/^[\x20-\x7E]+$/.test(clean)) {
      throw new AppError('Code 128 barcode must be 3-64 printable ASCII characters', 400, 'INVALID_BARCODE');
    }
  }

  return { barcode: clean, barcodeType: type };
}

/**
 * Generates an internal store SKU/barcode using Code-128 format (never fabricates GS1 prefixes).
 */
function generateInternalCode128(prefix = 'SSC') {
  const cleanPrefix = String(prefix || 'SSC')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'SSC';
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${cleanPrefix}-${datePart}-${randomPart}`;
}

async function generateBarcodePng(barcode, barcodeType = 'CODE128') {
  const { barcode: text, barcodeType: type } = validateBarcodeValue(barcode, barcodeType);
  const bcid = BWIP_SYMBOLOGY_MAP[type];

  return bwipjs.toBuffer({
    bcid,
    text,
    scale: 3,
    height: 14,
    includetext: true,
    textxalign: 'center',
    textsize: 11,
    paddingwidth: 8,
    paddingheight: 6,
    backgroundcolor: 'FFFFFF',
  });
}

async function generateBarcodeSvg(barcode, barcodeType = 'CODE128') {
  const { barcode: text, barcodeType: type } = validateBarcodeValue(barcode, barcodeType);
  const bcid = BWIP_SYMBOLOGY_MAP[type];

  return bwipjs.toSVG({
    bcid,
    text,
    scale: 3,
    height: 14,
    includetext: true,
    textxalign: 'center',
    textsize: 11,
    paddingwidth: 8,
    paddingheight: 6,
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function generatePrintableLabelHtml(product, storeName = 'SmartCart Superstore') {
  const svg = await generateBarcodeSvg(product.barcode, product.barcode_type || 'CODE128');
  const priceText = Number(product.price).toFixed(2);
  const gstText = Number(product.gst_percent || 0).toFixed(0);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Barcode Label - ${escapeHtml(product.product_name)}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; background: #f5f5f5; }
    .label {
      width: 320px; background: #fff; border: 1px dashed #333; border-radius: 6px;
      padding: 14px 16px; text-align: center; box-sizing: border-box;
    }
    .store { font-size: 11px; color: #555; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px; }
    .name { font-size: 15px; font-weight: 700; color: #111; margin-bottom: 4px; }
    .meta { font-size: 12px; color: #444; margin-bottom: 8px; }
    .price { font-size: 16px; font-weight: 700; color: #0b5ed7; margin-bottom: 8px; }
    .barcode svg { max-width: 100%; height: auto; }
    .actions { margin-top: 16px; }
    @media print { .actions { display: none; } body { background: #fff; margin: 0; } }
  </style>
</head>
<body>
  <div class="label">
    <div class="store">${escapeHtml(storeName)}</div>
    <div class="name">${escapeHtml(product.product_name)}</div>
    <div class="meta">SKU: ${escapeHtml(product.sku)} &bull; GST: ${gstText}%</div>
    <div class="price">MRP: &#8377;${priceText}</div>
    <div class="barcode">${svg}</div>
  </div>
  <div class="actions">
    <button onclick="window.print()">Print Label</button>
  </div>
</body>
</html>`;
}

module.exports = {
  validateBarcodeValue,
  generateInternalCode128,
  generateBarcodePng,
  generateBarcodeSvg,
  generatePrintableLabelHtml,
};
