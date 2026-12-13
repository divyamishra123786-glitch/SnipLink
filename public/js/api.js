(function initApi(global) {
  const OWNER_TOKEN_KEY = 'sniplink_owner_token';

  function getOwnerToken() {
    let token = localStorage.getItem(OWNER_TOKEN_KEY);
    if (!token) {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        token = global.crypto.randomUUID();
      } else {
        token = `tok_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      }
      localStorage.setItem(OWNER_TOKEN_KEY, token);
    }
    return token;
  }

  async function request(url, options = {}) {
    const headers = {
      'X-Owner-Token': getOwnerToken(),
      ...(options.headers || {}),
    };

    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch {
      const netErr = new Error('Unable to reach the SnipLink server. Check your connection.');
      netErr.isNetworkError = true;
      throw netErr;
    }

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const message =
        isJson && data && data.error && data.error.message
          ? data.error.message
          : `Request failed with status ${response.status}`;
      const err = new Error(message);
      err.status = response.status;
      err.code = isJson && data && data.error ? data.error.code : 'REQUEST_FAILED';
      throw err;
    }

    return data;
  }

  global.SnipAPI = {
    getOwnerToken,
    createLink(payload) {
      return request('/api/links', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    listLinks({ q = '', sort = 'newest', page = 1, limit = 10 } = {}) {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sort,
      });
      if (q) params.set('q', q);
      return request(`/api/links?${params.toString()}`);
    },
    getStats(code) {
      return request(`/api/links/${encodeURIComponent(code)}/stats`);
    },
    deleteLink(code) {
      return request(`/api/links/${encodeURIComponent(code)}`, {
        method: 'DELETE',
      });
    },
    getQrUrl(code) {
      return `/api/links/${encodeURIComponent(code)}/qr`;
    },
  };
})(window);
