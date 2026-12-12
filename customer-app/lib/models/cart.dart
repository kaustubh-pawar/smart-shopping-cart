class CartItem {
  final int cartItemId;
  final int productId;
  final String productName;
  final String sku;
  final String barcode;
  final double unitPrice;
  final double gstPercent;
  final int quantity;
  final int stockQuantity;
  final double taxAmount;
  final double lineTotal;

  const CartItem({
    required this.cartItemId,
    required this.productId,
    required this.productName,
    required this.sku,
    required this.barcode,
    required this.unitPrice,
    required this.gstPercent,
    required this.quantity,
    required this.stockQuantity,
    required this.taxAmount,
    required this.lineTotal,
  });

  factory CartItem.fromJson(Map<String, dynamic> json) {
    return CartItem(
      cartItemId: (json['cart_item_id'] as num).toInt(),
      productId: (json['product_id'] as num).toInt(),
      productName: json['product_name'] as String? ?? '',
      sku: json['sku'] as String? ?? '',
      barcode: json['barcode'] as String? ?? '',
      unitPrice: double.tryParse('${json['unit_price'] ?? json['price']}') ?? 0.0,
      gstPercent: double.tryParse('${json['gst_percent']}') ?? 0.0,
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      stockQuantity: (json['stock_quantity'] as num?)?.toInt() ?? 0,
      taxAmount: double.tryParse('${json['tax_amount']}') ?? 0.0,
      lineTotal: double.tryParse('${json['line_total']}') ?? 0.0,
    );
  }
}

class Cart {
  final int cartId;
  final List<CartItem> items;
  final int itemCount;
  final double subtotal;
  final double taxAmount;
  final double grandTotal;

  const Cart({
    required this.cartId,
    required this.items,
    required this.itemCount,
    required this.subtotal,
    required this.taxAmount,
    required this.grandTotal,
  });

  const Cart.empty()
      : cartId = 0,
        items = const [],
        itemCount = 0,
        subtotal = 0.0,
        taxAmount = 0.0,
        grandTotal = 0.0;

  factory Cart.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List<dynamic>? ?? []);
    return Cart(
      cartId: (json['cart_id'] as num?)?.toInt() ?? 0,
      items: rawItems
          .map((e) => CartItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      itemCount: (json['item_count'] as num?)?.toInt() ?? 0,
      subtotal: double.tryParse('${json['subtotal']}') ?? 0.0,
      taxAmount: double.tryParse('${json['tax_amount']}') ?? 0.0,
      grandTotal: double.tryParse('${json['grand_total']}') ?? 0.0,
    );
  }
}
