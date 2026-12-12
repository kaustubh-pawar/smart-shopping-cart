// Configure API base URL for local development or Railway production URL.
// Example Railway URL: "https://your-backend-service.up.railway.app/api"
window.APP_CONFIG = {
  API_BASE_URL:
    localStorage.getItem('SSC_API_BASE_URL') ||
    'http://localhost:5001/api',
  PORTAL_NAME: 'Salesperson Portal',
  TOKEN_KEY: 'ssc_staff_token',
  USER_KEY: 'ssc_staff_user',
};
