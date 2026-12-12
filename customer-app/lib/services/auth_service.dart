import '../models/user.dart';
import 'api_client.dart';

class AuthService {
  final ApiClient _client;

  AuthService(this._client);

  Future<User> register({
    required String fullName,
    required String email,
    required String password,
    String? phone,
  }) async {
    final res = await _client.post('/auth/register', {
      'full_name': fullName,
      'email': email,
      'password': password,
      if (phone != null && phone.isNotEmpty) 'phone': phone,
    });
    final data = res['data'] as Map<String, dynamic>;
    await _client.saveToken(data['token'] as String);
    return User.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<User> login({
    required String email,
    required String password,
  }) async {
    final res = await _client.post('/auth/login', {
      'email': email,
      'password': password,
    });
    final data = res['data'] as Map<String, dynamic>;
    await _client.saveToken(data['token'] as String);
    return User.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<User> fetchProfile() async {
    final res = await _client.get('/auth/profile');
    final data = res['data'] as Map<String, dynamic>;
    return User.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<User> updateProfile({
    required String fullName,
    String? phone,
  }) async {
    final res = await _client.put('/auth/profile', {
      'full_name': fullName,
      'phone': phone,
    });
    final data = res['data'] as Map<String, dynamic>;
    return User.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<void> logout() async {
    try {
      await _client.post('/auth/logout', {});
    } catch (_) {}
    await _client.clearToken();
  }
}
