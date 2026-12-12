class Product {
  final int productId;
  final String productName;
  final String? description;
  final String sku;
  final String barcode;
  final String barcodeType;
  final int categoryId;
  final String categoryName;
  final double price;
  final double gstPercent;
  final int stockQuantity;
  final String? imageUrl;
  final String status;

  const Product({
    required this.productId,
    required this.productName,
    this.description,
    required this.sku,
    required this.barcode,
    required this.barcodeType,
    required this.categoryId,
    required this.categoryName,
    required this.price,
    required this.gstPercent,
    required this.stockQuantity,
    this.imageUrl,
    required this.status,
  });

  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      productId: (json['product_id'] as num).toInt(),
      productName: json['product_name'] as String? ?? '',
      description: json['description'] as String?,
      sku: json['sku'] as String? ?? '',
      barcode: json['barcode'] as String? ?? '',
      barcodeType: json['barcode_type'] as String? ?? 'CODE128',
      categoryId: (json['category_id'] as num?)?.toInt() ?? 0,
      categoryName: json['category_name'] as String? ?? '',
      price: double.tryParse('${json['price']}') ?? 0.0,
      gstPercent: double.tryParse('${json['gst_percent']}') ?? 0.0,
      stockQuantity: (json['stock_quantity'] as num?)?.toInt() ?? 0,
      imageUrl: json['image_url'] as String?,
      status: json['status'] as String? ?? 'active',
    );
  }
}
