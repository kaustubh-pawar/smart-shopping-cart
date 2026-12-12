window.Auth = {
  getUser() {
    try {
      const raw = localStorage.getItem(window.APP_CONFIG.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  },
  getToken() {
    return localStorage.getItem(window.APP_CONFIG.TOKEN_KEY);
  },
  saveSession(token, user) {
    localStorage.setItem(window.APP_CONFIG.TOKEN_KEY, token);
    localStorage.setItem(window.APP_CONFIG.USER_KEY, JSON.stringify(user));
  },
  async logout() {
    try {
      await window.API.post('/auth/logout', {});
    } catch (_) {
      // Ignore network errors on logout
    }
    localStorage.removeItem(window.APP_CONFIG.TOKEN_KEY);
    localStorage.removeItem(window.APP_CONFIG.USER_KEY);
    window.location.href = 'login.html';
  },
  requireStaff() {
    const token = this.getToken();
    const user = this.getUser();
    if (!token || !user || !['staff', 'admin'].includes(user.role)) {
      window.location.href = 'login.html';
      return null;
    }
    return user;
  },
};
