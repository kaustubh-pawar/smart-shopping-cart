import 'package:flutter/foundation.dart';

/// API configuration for the Customer Flutter Application.
///
/// Automatically uses `http://10.0.2.2:5001/api` on Android emulators and
/// `http://localhost:5001/api` on web/desktop during local development.
/// For Railway production deployment, replace with your HTTPS domain:
///   https://YOUR-RAILWAY-API-DOMAIN/api
class ApiConfig {
  static String get defaultBaseUrl {
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:5001/api';
    }
    return 'http://localhost:5001/api';
  }

  static String baseUrl = defaultBaseUrl;

  static const Duration requestTimeout = Duration(seconds: 20);
}
