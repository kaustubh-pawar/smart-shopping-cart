import 'package:flutter/foundation.dart';
import '../models/user.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';

class AuthProvider extends ChangeNotifier {
  final ApiClient apiClient;
  final AuthService authService;

  User? _user;
  bool _isLoading = false;
  String? _error;

  AuthProvider({required this.apiClient, required this.authService});

  User? get user => _user;
  bool get isAuthenticated => _user != null;
  bool get isLoading => _isLoading;
  String? get error => _error;

  Future<bool> restoreSession() async {
    await apiClient.initBaseUrl();
    final token = await apiClient.getToken();
    if (token == null || token.isEmpty) {
      return false;
    }
    try {
      _user = await authService.fetchProfile();
      notifyListeners();
      return true;
    } catch (_) {
      await apiClient.clearToken();
      _user = null;
      notifyListeners();
      return false;
    }
  }

  Future<bool> login(String email, String password) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      _user = await authService.login(email: email, password: password);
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

  Future<bool> register({
    required String fullName,
    required String email,
    required String password,
    String? phone,
  }) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      _user = await authService.register(
        fullName: fullName,
        email: email,
        password: password,
        phone: phone,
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

  Future<bool> updateProfile(String fullName, String? phone) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      _user = await authService.updateProfile(fullName: fullName, phone: phone);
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

  Future<void> logout() async {
    await authService.logout();
    _user = null;
    notifyListeners();
  }
}
