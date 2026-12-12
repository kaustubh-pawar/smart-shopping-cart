import 'package:flutter/foundation.dart';
import '../models/order.dart';
import '../services/order_service.dart';

class OrderProvider extends ChangeNotifier {
  final OrderService orderService;

  List<OrderModel> _orders = [];
  OrderModel? _activeOrder;
  bool _isLoading = false;
  String? _error;

  OrderProvider({required this.orderService});

  List<OrderModel> get orders => _orders;
  OrderModel? get activeOrder => _activeOrder;
  bool get isLoading => _isLoading;
  String? get error => _error;

  Future<void> fetchOrders() async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _orders = await orderService.listOrders();
    } catch (e) {
      _error = e.toString();
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<OrderModel?> createOrderFromCart() async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _activeOrder = await orderService.createOrder();
      _isLoading = false;
      notifyListeners();
      return _activeOrder;
    } catch (e) {
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
      return null;
    }
  }

  Future<OrderModel?> fetchOrderDetails(int orderId) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _activeOrder = await orderService.getOrderDetails(orderId);
      _isLoading = false;
      notifyListeners();
      return _activeOrder;
    } catch (e) {
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
      return null;
    }
  }
}
