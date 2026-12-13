/// API configuration for the Customer Flutter Application.
///
/// Points directly to the live Railway backend service.
class ApiConfig {
  static const String defaultBaseUrl =
      'https://smart-shopping-cart.up.railway.app/api';

  static String baseUrl = defaultBaseUrl;

  static const Duration requestTimeout = Duration(seconds: 20);
}
