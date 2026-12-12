import '../models/order.dart';
import 'api_client.dart';

class OrderService {
  final ApiClient _client;

  OrderService(this._client);

  Future<OrderModel> createOrder() async {
    final res = await _client.post('/orders');
    final data = res['data'] as Map<String, dynamic>;
    return OrderModel.fromJson(
      data['order'] as Map<String, dynamic>,
      rawItems: data['items'] as List<dynamic>?,
    );
  }

  Future<List<OrderModel>> listOrders() async {
    final res = await _client.get('/orders');
    final data = res['data'] as Map<String, dynamic>;
    final list = data['orders'] as List<dynamic>? ?? [];
    return list
        .map((e) => OrderModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<OrderModel> getOrderDetails(int orderId) async {
    final res = await _client.get('/orders/$orderId');
    final data = res['data'] as Map<String, dynamic>;
    return OrderModel.fromJson(
      data['order'] as Map<String, dynamic>,
      rawItems: data['items'] as List<dynamic>?,
      paymentJson: data['payment'] as Map<String, dynamic>?,
    );
  }

  Future<Map<String, dynamic>> getOrderQr(int orderId) async {
    final res = await _client.get('/orders/$orderId/qr');
    return res['data'] as Map<String, dynamic>;
  }

  Future<List<int>> downloadInvoicePdf(int orderId) async {
    return _client.getBytes('/orders/$orderId/invoice');
  }
}
