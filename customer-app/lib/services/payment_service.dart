import 'api_client.dart';

class PaymentOrderSession {
  final int orderId;
  final String orderNumber;
  final String gatewayOrderId;
  final int amountPaise;
  final double amountRupees;
  final String currency;
  final String razorpayKeyId;
  final bool simulated;

  PaymentOrderSession({
    required this.orderId,
    required this.orderNumber,
    required this.gatewayOrderId,
    required this.amountPaise,
    required this.amountRupees,
    required this.currency,
    required this.razorpayKeyId,
    required this.simulated,
  });

  factory PaymentOrderSession.fromJson(Map<String, dynamic> json) {
    return PaymentOrderSession(
      orderId: (json['order_id'] as num).toInt(),
      orderNumber: json['order_number'] as String? ?? '',
      gatewayOrderId: json['gateway_order_id'] as String? ?? '',
      amountPaise: (json['amount'] as num).toInt(),
      amountRupees: double.tryParse('${json['amount_rupees']}') ?? 0.0,
      currency: json['currency'] as String? ?? 'INR',
      razorpayKeyId: json['razorpay_key_id'] as String? ?? '',
      simulated: json['simulated'] as bool? ?? false,
    );
  }
}

class PaymentService {
  final ApiClient _client;

  PaymentService(this._client);

  Future<PaymentOrderSession> createPaymentOrder(int orderId) async {
    final res = await _client.post('/payments/create', {'order_id': orderId});
    return PaymentOrderSession.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> verifyPayment({
    required int orderId,
    required String razorpayOrderId,
    required String razorpayPaymentId,
    required String razorpaySignature,
  }) async {
    final res = await _client.post('/payments/verify', {
      'order_id': orderId,
      'razorpay_order_id': razorpayOrderId,
      'razorpay_payment_id': razorpayPaymentId,
      'razorpay_signature': razorpaySignature,
    });
    return res['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> devSimulatePayment({
    required int orderId,
    required String razorpayOrderId,
  }) async {
    final res = await _client.post('/payments/dev-simulate', {
      'order_id': orderId,
      'razorpay_order_id': razorpayOrderId,
    });
    return res['data'] as Map<String, dynamic>;
  }
}
