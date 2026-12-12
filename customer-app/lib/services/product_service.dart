import '../models/product.dart';
import 'api_client.dart';

class ProductService {
  final ApiClient _client;

  ProductService(this._client);

  Future<List<Product>> listProducts({String? search}) async {
    final qs = search != null && search.isNotEmpty
        ? '?search=${Uri.encodeQueryComponent(search)}'
        : '';
    final res = await _client.get('/products$qs');
    final data = res['data'] as Map<String, dynamic>;
    final list = data['products'] as List<dynamic>? ?? [];
    return list
        .map((e) => Product.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<Product> getByBarcode(String barcode) async {
    final encoded = Uri.encodeComponent(barcode.trim());
    final res = await _client.get('/products/barcode/$encoded');
    final data = res['data'] as Map<String, dynamic>;
    return Product.fromJson(data['product'] as Map<String, dynamic>);
  }

  Future<Product> getById(int productId) async {
    final res = await _client.get('/products/$productId');
    final data = res['data'] as Map<String, dynamic>;
    return Product.fromJson(data['product'] as Map<String, dynamic>);
  }
}
