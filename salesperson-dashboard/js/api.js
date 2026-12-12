(function () {
  function getToken() {
    return localStorage.getItem(window.APP_CONFIG.TOKEN_KEY);
  }

  async function request(path, options = {}) {
    const url = `${window.APP_CONFIG.API_BASE_URL}${path}`;
    const headers = { ...(options.headers || {}) };

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
      body:
        options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (response.status === 401 && !path.includes('/auth/login')) {
      localStorage.removeItem(window.APP_CONFIG.TOKEN_KEY);
      localStorage.removeItem(window.APP_CONFIG.USER_KEY);
      window.location.href = 'login.html';
      return null;
    }

    if (!response.ok && !(data && data.data && data.data.result)) {
      const msg =
        (data && data.error && data.error.message) ||
        (data && data.message) ||
        `Request failed (${response.status})`;
      const err = new Error(msg);
      err.status = response.status;
      err.payload = data;
      throw err;
    }

    return data;
  }

  window.API = {
    get: (path) => request(path, { method: 'GET' }),
    post: (path, body) => request(path, { method: 'POST', body }),
    put: (path, body) => request(path, { method: 'PUT', body }),
    delete: (path) => request(path, { method: 'DELETE' }),
  };
})();
