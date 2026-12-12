const PDFDocument = require('pdfkit');

function formatCurrency(val) {
  return `INR ${Number(val || 0).toFixed(2)}`;
}

/**
 * Generates an itemized PDF tax invoice buffer using PDFKit.
 */
function buildInvoicePdfBuffer({ order, items, payment, storeSettings }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const chunks = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const storeName = storeSettings.store_name || 'SmartCart Superstore';
      const storeAddress = storeSettings.store_address || '101 Tech Park Avenue, Bengaluru';
      const storePhone = storeSettings.store_phone || '+91-80-4123-4567';
      const storeGstin = storeSettings.store_gstin || '29ABCDE1234F1Z5';

      // Header
      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .fillColor('#0f172a')
        .text(storeName, { align: 'left' });

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor('#475569')
        .text(storeAddress)
        .text(`Phone: ${storePhone}  |  GSTIN: ${storeGstin}`);

      doc.moveUp(2.6);
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor('#1d4ed8')
        .text('TAX INVOICE', { align: 'right' });

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor('#334155')
        .text(`Invoice No: ${order.invoice_number || 'PENDING'}`, { align: 'right' })
        .text(`Order ID: ${order.order_number} (#${order.order_id})`, { align: 'right' })
        .text(`Date: ${new Date(order.created_at).toLocaleString('en-IN')}`, { align: 'right' });

      doc.moveDown(1.5);
      doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(0.8);

      // Customer & Payment Info
      const infoTop = doc.y;
      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor('#0f172a')
        .text('Billed To:', 45, infoTop);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#334155')
        .text(order.customer_name || 'Customer', 45, infoTop + 15)
        .text(order.customer_email || '', 45, infoTop + 29)
        .text(order.customer_phone || '', 45, infoTop + 43);

      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor('#0f172a')
        .text('Payment Details:', 320, infoTop);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#334155')
        .text(`Status: ${order.payment_status}`, 320, infoTop + 15)
        .text(`Method: ${(payment && payment.payment_method) || 'Razorpay'}`, 320, infoTop + 29)
        .text(`Ref ID: ${(payment && payment.gateway_payment_id) || 'N/A'}`, 320, infoTop + 43);

      doc.y = infoTop + 68;
      doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(0.7);

      // Table Header
      const colX = {
        no: 45,
        item: 70,
        qty: 270,
        rate: 315,
        gst: 390,
        tax: 435,
        total: 495,
      };

      const headerY = doc.y;
      doc.rect(45, headerY - 4, 505, 22).fill('#f1f5f9');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text('#', colX.no, headerY + 2);
      doc.text('Product', colX.item, headerY + 2);
      doc.text('Qty', colX.qty, headerY + 2, { width: 35, align: 'right' });
      doc.text('Unit Price', colX.rate, headerY + 2, { width: 65, align: 'right' });
      doc.text('GST%', colX.gst, headerY + 2, { width: 40, align: 'right' });
      doc.text('Tax', colX.tax, headerY + 2, { width: 55, align: 'right' });
      doc.text('Total', colX.total, headerY + 2, { width: 55, align: 'right' });

      doc.y = headerY + 24;

      // Table Rows
      doc.font('Helvetica').fontSize(9).fillColor('#1e293b');
      items.forEach((item, idx) => {
        if (doc.y > 720) {
          doc.addPage();
        }
        const rowY = doc.y;
        doc.text(String(idx + 1), colX.no, rowY);
        doc.text(`${item.product_name}\nSKU: ${item.sku}`, colX.item, rowY, { width: 195 });
        doc.text(String(item.quantity), colX.qty, rowY, { width: 35, align: 'right' });
        doc.text(Number(item.unit_price).toFixed(2), colX.rate, rowY, { width: 65, align: 'right' });
        doc.text(`${Number(item.gst_percent).toFixed(0)}%`, colX.gst, rowY, { width: 40, align: 'right' });
        doc.text(Number(item.tax_amount).toFixed(2), colX.tax, rowY, { width: 55, align: 'right' });
        doc.text(Number(item.line_total).toFixed(2), colX.total, rowY, { width: 55, align: 'right' });

        doc.y = Math.max(doc.y, rowY + 24);
        doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(45, doc.y).lineTo(550, doc.y).stroke();
        doc.y += 6;
      });

      doc.moveDown(0.8);

      // Summary Box
      const sumX = 360;
      doc.font('Helvetica').fontSize(10).fillColor('#334155');
      doc.text('Subtotal:', sumX, doc.y, { width: 95, align: 'right' });
      doc.text(formatCurrency(order.subtotal), 460, doc.y - 12, { width: 90, align: 'right' });

      doc.moveDown(0.4);
      doc.text('Total GST / Tax:', sumX, doc.y, { width: 95, align: 'right' });
      doc.text(formatCurrency(order.tax_amount), 460, doc.y - 12, { width: 90, align: 'right' });

      doc.moveDown(0.5);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a');
      doc.text('Grand Total:', sumX, doc.y, { width: 95, align: 'right' });
      doc.text(formatCurrency(order.grand_total), 460, doc.y - 14, { width: 90, align: 'right' });

      doc.moveDown(2.5);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#64748b')
        .text(
          'This is a computer-generated digital invoice. Present your checkout QR code to the store salesperson at the exit gate.',
          45,
          doc.y,
          { align: 'center', width: 505 }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  buildInvoicePdfBuffer,
};
