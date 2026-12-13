// Auto-uses same-origin API when hosted together on backend/Railway, or localhost:5001 in local dev.
(function () {
  var isSeparateStaticServer =
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port !== '5001';

  var defaultApiUrl = isSeparateStaticServer
    ? 'http://localhost:5001/api'
    : window.location.origin + '/api';

  var saved = localStorage.getItem('SSC_API_BASE_URL');
  var isValidSaved = saved && /^https?:\/\/.+/.test(saved);
  // Ignore stale localhost override when running on a deployed HTTPS origin
  if (window.location.protocol === 'https:' && saved && saved.indexOf('http://localhost') === 0) {
    isValidSaved = false;
    localStorage.removeItem('SSC_API_BASE_URL');
  }

  window.APP_CONFIG = {
    API_BASE_URL: isValidSaved ? saved : defaultApiUrl,
    PORTAL_NAME: 'Salesperson Portal',
    TOKEN_KEY: 'ssc_staff_token',
    USER_KEY: 'ssc_staff_user',
    IS_SAME_ORIGIN: !isSeparateStaticServer,
  };
})();
