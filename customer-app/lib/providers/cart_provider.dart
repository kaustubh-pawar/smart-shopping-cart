import 'package:flutter/foundation.dart';
import '../models/cart.dart';
import '../services/cart_service.dart';

class CartProvider extends ChangeNotifier {
  final CartService cartService;

  Cart _cart = const Cart.empty();
  bool _isLoading = false;
  String? _error;

  CartProvider({required this.cartService});

  Cart get cart => _cart;
  bool get isLoading => _isLoading;
  String? get error => _error;

  Future<void> fetchCart() async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _cart = await cartService.getCart();
    } catch (e) {
      _error = e.toString();
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> addProduct({int? productId, String? barcode, int quantity = 1}) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _cart = await cartService.addProduct(
        productId: productId,
        barcode: barcode,
        quantity: quantity,
      );
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> updateQuantity(int cartItemId, int quantity) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _cart = await cartService.updateQuantity(cartItemId, quantity);
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> removeItem(int cartItemId) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _cart = await cartService.removeItem(cartItemId);
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  void clearLocalCart() {
    _cart = const Cart.empty();
    notifyListeners();
  }
}
