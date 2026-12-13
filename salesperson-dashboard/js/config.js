// Auto-uses same-origin API when hosted together on Railway, or localhost:5001 in local dev.
(function () {
  var isLocalSeparatePort =
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port !== '5001';

  var defaultApiUrl = isLocalSeparatePort
    ? 'http://localhost:5001/api'
    : window.location.origin + '/api';

  window.APP_CONFIG = {
    API_BASE_URL: localStorage.getItem('SSC_API_BASE_URL') || defaultApiUrl,
    PORTAL_NAME: 'Salesperson Portal',
    TOKEN_KEY: 'ssc_staff_token',
    USER_KEY: 'ssc_staff_user',
  };
})();
