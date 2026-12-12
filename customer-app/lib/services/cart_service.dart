import '../models/cart.dart';
import 'api_client.dart';

class CartService {
  final ApiClient _client;

  CartService(this._client);

  Future<Cart> getCart() async {
    final res = await _client.get('/cart');
    final data = res['data'] as Map<String, dynamic>;
    return Cart.fromJson(data['cart'] as Map<String, dynamic>);
  }

  Future<Cart> addProduct({int? productId, String? barcode, int quantity = 1}) async {
    final res = await _client.post('/cart/items', {
      if (productId != null) 'product_id': productId,
      if (barcode != null) 'barcode': barcode,
      'quantity': quantity,
    });
    final data = res['data'] as Map<String, dynamic>;
    return Cart.fromJson(data['cart'] as Map<String, dynamic>);
  }

  Future<Cart> updateQuantity(int cartItemId, int quantity) async {
    final res = await _client.put('/cart/items/$cartItemId', {
      'quantity': quantity,
    });
    final data = res['data'] as Map<String, dynamic>;
    return Cart.fromJson(data['cart'] as Map<String, dynamic>);
  }

  Future<Cart> removeItem(int cartItemId) async {
    final res = await _client.delete('/cart/items/$cartItemId');
    final data = res['data'] as Map<String, dynamic>;
    return Cart.fromJson(data['cart'] as Map<String, dynamic>);
  }

  Future<Cart> clearCart() async {
    final res = await _client.delete('/cart');
    final data = res['data'] as Map<String, dynamic>;
    return Cart.fromJson(data['cart'] as Map<String, dynamic>);
  }
}
