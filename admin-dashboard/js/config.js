window.APP_CONFIG = {
  API_BASE_URL:
    localStorage.getItem('SSC_ADMIN_API_BASE_URL') ||
    'http://localhost:5001/api',
  PORTAL_NAME: 'Admin Portal',
  TOKEN_KEY: 'ssc_admin_token',
  USER_KEY: 'ssc_admin_user',
};
