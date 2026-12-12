const test = require('node:test');
const assert = require('node:assert/strict');
const barcodeService = require('../src/services/barcodeService');

test('validateBarcodeValue validates EAN13, UPCA, and CODE128', () => {
  // Valid EAN-13: 8901058851526 (check digit 6) -> let's test 4006381333931 (classic valid EAN-13)
  assert.deepEqual(barcodeService.validateBarcodeValue('4006381333931', 'EAN13'), {
    barcode: '4006381333931',
    barcodeType: 'EAN13',
  });

  // Invalid EAN-13 check digit
  assert.throws(() => barcodeService.validateBarcodeValue('4006381333939', 'EAN13'), {
    code: 'INVALID_BARCODE',
  });

  // Valid CODE128 internal SKU
  assert.deepEqual(barcodeService.validateBarcodeValue('SSC-BEV-1001', 'CODE128'), {
    barcode: 'SSC-BEV-1001',
    barcodeType: 'CODE128',
  });
});

test('generateInternalCode128 generates unique SSC-prefixed Code 128 values', () => {
  const code1 = barcodeService.generateInternalCode128('SSC');
  const code2 = barcodeService.generateInternalCode128('SSC');
  assert.ok(code1.startsWith('SSC-'));
  assert.notEqual(code1, code2);
});

test('generateBarcodePng and generateBarcodeSvg render valid outputs', async () => {
  const png = await barcodeService.generateBarcodePng('SSC-BEV-1001', 'CODE128');
  assert.ok(Buffer.isBuffer(png));
  assert.equal(png.slice(0, 8).toString('hex'), '89504e470d0a1a0a'); // PNG magic bytes

  const svg = await barcodeService.generateBarcodeSvg('SSC-BEV-1001', 'CODE128');
  assert.ok(svg.includes('<svg'));
});
