import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/api_config.dart';

class ApiException implements Exception {
  final String message;
  final int statusCode;
  final String? code;

  ApiException(this.message, {this.statusCode = 500, this.code});

  @override
  String toString() => message;
}

class ApiClient {
  static const String _tokenKey = 'ssc_customer_token';
  static const String _baseUrlKey = 'ssc_customer_api_base_url';

  Future<void> initBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_baseUrlKey);
    if (saved != null && saved.isNotEmpty) {
      if (saved.contains('f6c830c8') || saved.contains('b1d15a55')) {
        await prefs.remove(_baseUrlKey);
        ApiConfig.baseUrl = ApiConfig.defaultBaseUrl;
      } else {
        ApiConfig.baseUrl = saved;
      }
    }
  }

  Future<void> setBaseUrl(String url) async {
    final clean = url.trim().replaceAll(RegExp(r'/+$'), '');
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_baseUrlKey, clean);
    ApiConfig.baseUrl = clean;
  }

  Future<String?> getToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey);
  }

  Future<void> saveToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token);
  }

  Future<void> clearToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
  }

  Future<Map<String, String>> _headers({bool includeAuth = true}) async {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (includeAuth) {
      final token = await getToken();
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  Future<Map<String, dynamic>> get(String path) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}$path');
    final res = await http
        .get(uri, headers: await _headers())
        .timeout(ApiConfig.requestTimeout);
    return _decodeResponse(res);
  }

  Future<Map<String, dynamic>> post(String path, [Map<String, dynamic>? body]) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}$path');
    final res = await http
        .post(
          uri,
          headers: await _headers(),
          body: body != null ? jsonEncode(body) : null,
        )
        .timeout(ApiConfig.requestTimeout);
    return _decodeResponse(res);
  }

  Future<Map<String, dynamic>> put(String path, Map<String, dynamic> body) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}$path');
    final res = await http
        .put(
          uri,
          headers: await _headers(),
          body: jsonEncode(body),
        )
        .timeout(ApiConfig.requestTimeout);
    return _decodeResponse(res);
  }

  Future<Map<String, dynamic>> delete(String path) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}$path');
    final res = await http
        .delete(uri, headers: await _headers())
        .timeout(ApiConfig.requestTimeout);
    return _decodeResponse(res);
  }

  Future<List<int>> getBytes(String path) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}$path');
    final token = await getToken();
    final res = await http.get(
      uri,
      headers: {
        if (token != null) 'Authorization': 'Bearer $token',
      },
    ).timeout(ApiConfig.requestTimeout);

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return res.bodyBytes;
    }
    throw ApiException('Failed to download file (${res.statusCode})', statusCode: res.statusCode);
  }

  Map<String, dynamic> _decodeResponse(http.Response res) {
    Map<String, dynamic> decoded = {};
    try {
      if (res.body.isNotEmpty) {
        decoded = jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {
      throw ApiException(
        'Unexpected server response (${res.statusCode})',
        statusCode: res.statusCode,
      );
    }

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return decoded;
    }

    final errorObj = decoded['error'] as Map<String, dynamic>?;
    final msg = errorObj?['message'] as String? ??
        decoded['message'] as String? ??
        'Request failed (${res.statusCode})';
    final code = errorObj?['code'] as String?;
    throw ApiException(msg, statusCode: res.statusCode, code: code);
  }
}
