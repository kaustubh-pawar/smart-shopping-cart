import 'package:flutter_test/flutter_test.dart';
import 'package:smart_shopping_cart/models/cart.dart';
import 'package:smart_shopping_cart/models/order.dart';
import 'package:smart_shopping_cart/models/product.dart';

void main() {
  test('Product.fromJson parses numeric string fields cleanly', () {
    final p = Product.fromJson({
      'product_id': 1,
      'product_name': 'Fresh Press Orange Juice 1L',
      'sku': 'SSC-BEV-1001',
      'barcode': 'SSC-BEV-1001',
      'barcode_type': 'CODE128',
      'category_id': 1,
      'category_name': 'Beverages',
      'price': '120.00',
      'gst_percent': '12.00',
      'stock_quantity': 45,
      'status': 'active',
    });

    expect(p.productId, 1);
    expect(p.price, 120.0);
    expect(p.gstPercent, 12.0);
    expect(p.stockQuantity, 45);
  });

  test('Cart.fromJson parses server-computed totals', () {
    final cart = Cart.fromJson({
      'cart_id': 7,
      'item_count': 2,
      'subtotal': 240.0,
      'tax_amount': 28.8,
      'grand_total': 268.8,
      'items': [
        {
          'cart_item_id': 11,
          'product_id': 1,
          'product_name': 'Fresh Press Orange Juice 1L',
          'sku': 'SSC-BEV-1001',
          'barcode': 'SSC-BEV-1001',
          'unit_price': 120.0,
          'gst_percent': 12.0,
          'quantity': 2,
          'stock_quantity': 45,
          'tax_amount': 28.8,
          'line_total': 268.8,
        }
      ],
    });

    expect(cart.items.length, 1);
    expect(cart.grandTotal, 268.8);
  });

  test('OrderModel.fromJson handles paid order with QR payload', () {
    final order = OrderModel.fromJson({
      'order_id': 9,
      'order_number': 'ORD-20261212-AB12',
      'invoice_number': 'INV-20261212-00009',
      'subtotal': 240.0,
      'tax_amount': 28.8,
      'grand_total': 268.8,
      'payment_status': 'PAID',
      'order_status': 'PAID',
      'qr_token': 'SSC1.9.1900000000.nonce.sig',
      'created_at': '2026-12-12T10:00:00.000Z',
    });

    expect(order.paymentStatus, 'PAID');
    expect(order.qrToken, isNotNull);
  });
}
