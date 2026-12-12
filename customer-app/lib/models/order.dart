class OrderItem {
  final int productId;
  final String productName;
  final String sku;
  final String barcode;
  final int quantity;
  final double unitPrice;
  final double gstPercent;
  final double taxAmount;
  final double lineTotal;

  const OrderItem({
    required this.productId,
    required this.productName,
    required this.sku,
    required this.barcode,
    required this.quantity,
    required this.unitPrice,
    required this.gstPercent,
    required this.taxAmount,
    required this.lineTotal,
  });

  factory OrderItem.fromJson(Map<String, dynamic> json) {
    return OrderItem(
      productId: (json['product_id'] as num).toInt(),
      productName: json['product_name'] as String? ?? '',
      sku: json['sku'] as String? ?? '',
      barcode: json['barcode'] as String? ?? '',
      quantity: (json['quantity'] as num).toInt(),
      unitPrice: double.tryParse('${json['unit_price']}') ?? 0.0,
      gstPercent: double.tryParse('${json['gst_percent']}') ?? 0.0,
      taxAmount: double.tryParse('${json['tax_amount']}') ?? 0.0,
      lineTotal: double.tryParse('${json['line_total']}') ?? 0.0,
    );
  }
}

class OrderModel {
  final int orderId;
  final String orderNumber;
  final String? invoiceNumber;
  final double subtotal;
  final double taxAmount;
  final double grandTotal;
  final String paymentStatus;
  final String orderStatus;
  final String? qrToken;
  final DateTime? qrExpiresAt;
  final DateTime? exitVerifiedAt;
  final DateTime createdAt;
  final int? itemCount;
  final List<OrderItem> items;
  final String? gatewayPaymentId;

  const OrderModel({
    required this.orderId,
    required this.orderNumber,
    this.invoiceNumber,
    required this.subtotal,
    required this.taxAmount,
    required this.grandTotal,
    required this.paymentStatus,
    required this.orderStatus,
    this.qrToken,
    this.qrExpiresAt,
    this.exitVerifiedAt,
    required this.createdAt,
    this.itemCount,
    this.items = const [],
    this.gatewayPaymentId,
  });

  factory OrderModel.fromJson(
    Map<String, dynamic> json, {
    List<dynamic>? rawItems,
    Map<String, dynamic>? paymentJson,
  }) {
    return OrderModel(
      orderId: (json['order_id'] as num).toInt(),
      orderNumber: json['order_number'] as String? ?? '',
      invoiceNumber: json['invoice_number'] as String?,
      subtotal: double.tryParse('${json['subtotal']}') ?? 0.0,
      taxAmount: double.tryParse('${json['tax_amount']}') ?? 0.0,
      grandTotal: double.tryParse('${json['grand_total']}') ?? 0.0,
      paymentStatus: json['payment_status'] as String? ?? 'PENDING',
      orderStatus: json['order_status'] as String? ?? 'CREATED',
      qrToken: json['qr_token'] as String?,
      qrExpiresAt: json['qr_expires_at'] != null
          ? DateTime.tryParse('${json['qr_expires_at']}')
          : null,
      exitVerifiedAt: json['exit_verified_at'] != null
          ? DateTime.tryParse('${json['exit_verified_at']}')
          : null,
      createdAt: DateTime.tryParse('${json['created_at']}') ?? DateTime.now(),
      itemCount: (json['item_count'] as num?)?.toInt(),
      items: (rawItems ?? [])
          .map((e) => OrderItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      gatewayPaymentId: paymentJson?['gateway_payment_id'] as String?,
    );
  }
}
