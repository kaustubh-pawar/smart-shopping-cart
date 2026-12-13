/// API configuration for the Customer Flutter Application.
///
/// Configured for the Railway production backend service.
/// You can also override this at runtime from the Login or Profile screen.
class ApiConfig {
  static const String defaultBaseUrl =
      'https://smart-shopping-cart-production-b1d15a55.up.railway.app/api';

  static String baseUrl = defaultBaseUrl;

  static const Duration requestTimeout = Duration(seconds: 20);
}
