(function initApp() {
  const form = document.getElementById('shorten-form');
  const urlInput = document.getElementById('url-input');
  const aliasInput = document.getElementById('alias-input');
  const expirySelect = document.getElementById('expiry-select');
  const shortenBtn = document.getElementById('shorten-btn');
  const urlError = document.getElementById('url-error');

  const resultCard = document.getElementById('result-card');
  const resultShortUrl = document.getElementById('result-short-url');
  const resultMeta = document.getElementById('result-meta');
  const resultCopyBtn = document.getElementById('result-copy-btn');
  const resultQrBtn = document.getElementById('result-qr-btn');
  const resultOpenBtn = document.getElementById('result-open-btn');

  const apiBanner = document.getElementById('api-banner');
  const apiBannerMessage = document.getElementById('api-banner-message');
  const apiBannerDismiss = document.getElementById('api-banner-dismiss');

  const linksContainer = document.getElementById('links-container');
  const linksCount = document.getElementById('links-count');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const paginationWrap = document.getElementById('pagination-wrap');
  const loadMoreBtn = document.getElementById('load-more-btn');

  let lastCreatedCode = null;
  let currentLinks = [];
  let currentPage = 1;
  let searchTimer = null;

  function showInlineError(msg) {
    urlError.textContent = msg;
    urlError.classList.remove('hidden');
  }

  function clearInlineError() {
    urlError.textContent = '';
    urlError.classList.add('hidden');
  }

  function showApiBanner(msg) {
    apiBannerMessage.textContent = msg;
    apiBanner.classList.remove('hidden');
  }

  function hideApiBanner() {
    apiBanner.classList.add('hidden');
  }

  function validateUrlClient(value) {
    const trimmed = value.trim();
    if (!trimmed) return 'Please enter a URL to shorten.';
    if (trimmed.length > 2048) return 'URL must be 2048 characters or fewer.';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return 'Only http:// and https:// URLs are allowed.';
      }
    } catch {
      return 'Enter a valid URL starting with http:// or https://.';
    }
    return null;
  }

  urlInput.addEventListener('input', () => {
    if (!urlError.classList.contains('hidden')) {
      const err = validateUrlClient(urlInput.value);
      if (!err) clearInlineError();
    }
  });

  apiBannerDismiss.addEventListener('click', hideApiBanner);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearInlineError();

    const clientError = validateUrlClient(urlInput.value);
    if (clientError) {
      showInlineError(clientError);
      urlInput.focus();
      return;
    }

    const payload = {
      url: urlInput.value.trim(),
    };
    if (aliasInput.value.trim()) {
      payload.alias = aliasInput.value.trim();
    }
    if (expirySelect.value) {
      payload.expiresInDays = Number(expirySelect.value);
    }

    shortenBtn.disabled = true;
    shortenBtn.querySelector('.btn-label').textContent = 'Snipping...';

    try {
      const created = await window.SnipAPI.createLink(payload);
      hideApiBanner();

      lastCreatedCode = created.code;
      resultShortUrl.href = created.shortUrl;
      resultShortUrl.textContent = created.shortUrl;
      resultOpenBtn.href = created.shortUrl;
      resultMeta.textContent = created.expiresAt
        ? `Expires ${new Date(created.expiresAt).toLocaleDateString()}`
        : 'Never expires';

      resultCard.classList.remove('hidden');
      urlInput.value = '';
      aliasInput.value = '';
      expirySelect.value = '';

      if (window.SnipUI && typeof window.SnipUI.onLinkCreated === 'function') {
        window.SnipUI.onLinkCreated(created);
      }
    } catch (err) {
      if (err.isNetworkError || (err.status && err.status >= 500)) {
        showApiBanner(err.message);
      } else {
        showInlineError(err.message);
      }
    } finally {
      shortenBtn.disabled = false;
      shortenBtn.querySelector('.btn-label').textContent = 'Shorten';
    }
  });

  resultCopyBtn.addEventListener('click', async () => {
    const url = resultShortUrl.textContent;
    if (!url) return;
    if (window.SnipUI && typeof window.SnipUI.copyToClipboard === 'function') {
      await window.SnipUI.copyToClipboard(url, resultCopyBtn);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
    }
  });

  resultQrBtn.addEventListener('click', () => {
    if (lastCreatedCode && window.SnipUI && typeof window.SnipUI.openQrModal === 'function') {
      window.SnipUI.openQrModal(lastCreatedCode, resultShortUrl.textContent);
    }
  });

  window.SnipAppHelpers = {
    showApiBanner,
    hideApiBanner,
  };

  async function loadLinks({ append = false, animateNewest = false } = {}) {
    try {
      const data = await window.SnipAPI.listLinks({
        q: searchInput.value.trim(),
        sort: sortSelect.value,
        page: currentPage,
        limit: 10,
      });
      hideApiBanner();

      currentLinks = append ? currentLinks.concat(data.links) : data.links;
      linksCount.textContent = String(data.pagination.total);
      window.SnipUI.renderLinksList(linksContainer, currentLinks, { animateNewest });

      if (data.pagination.hasMore) {
        paginationWrap.classList.remove('hidden');
      } else {
        paginationWrap.classList.add('hidden');
      }
    } catch (err) {
      showApiBanner(err.message);
    }
  }

  window.SnipUI.onLinkCreated = () => {
    currentPage = 1;
    loadLinks({ append: false, animateNewest: true });
  };

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentPage = 1;
      function startPlaceholderTyping() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const samples = [
      'https://github.com/nodejs/node/releases',
      'https://developer.mozilla.org/en-US/docs/Web',
      'https://expressjs.com/en/guide/routing.html',
    ];
    let sampleIdx = 0;
    let charIdx = samples[0].length;
    let deleting = true;

    setInterval(() => {
      if (document.activeElement === urlInput || urlInput.value.length > 0) {
        return;
      }
      const target = samples[sampleIdx];
      if (deleting) {
        charIdx = Math.max(8, charIdx - 2);
        if (charIdx <= 8) {
          deleting = false;
          sampleIdx = (sampleIdx + 1) % samples.length;
        }
      } else {
        charIdx = Math.min(target.length, charIdx + 1);
        if (charIdx >= target.length) {
          deleting = true;
        }
      }
      urlInput.setAttribute('placeholder', samples[sampleIdx].slice(0, charIdx));
    }, 85);
  }

  startPlaceholderTyping();
  loadLinks();
    }, 220);
  });

  sortSelect.addEventListener('change', () => {
    currentPage = 1;
    function startPlaceholderTyping() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const samples = [
      'https://github.com/nodejs/node/releases',
      'https://developer.mozilla.org/en-US/docs/Web',
      'https://expressjs.com/en/guide/routing.html',
    ];
    let sampleIdx = 0;
    let charIdx = samples[0].length;
    let deleting = true;

    setInterval(() => {
      if (document.activeElement === urlInput || urlInput.value.length > 0) {
        return;
      }
      const target = samples[sampleIdx];
      if (deleting) {
        charIdx = Math.max(8, charIdx - 2);
        if (charIdx <= 8) {
          deleting = false;
          sampleIdx = (sampleIdx + 1) % samples.length;
        }
      } else {
        charIdx = Math.min(target.length, charIdx + 1);
        if (charIdx >= target.length) {
          deleting = true;
        }
      }
      urlInput.setAttribute('placeholder', samples[sampleIdx].slice(0, charIdx));
    }, 85);
  }

  startPlaceholderTyping();
  loadLinks();
  });

  loadMoreBtn.addEventListener('click', () => {
    currentPage += 1;
    loadLinks({ append: true });
  });

  linksContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    const code = btn.getAttribute('data-code');
    const url = btn.getAttribute('data-url');

    if (action === 'copy') {
      window.SnipUI.copyToClipboard(url, btn);
    } else if (action === 'qr') {
      window.SnipUI.openQrModal(code, url);
    } else if (action === 'stats' && typeof window.SnipUI.openStatsModal === 'function') {
      window.SnipUI.openStatsModal(code);
    } else if (action === 'delete') {
      window.SnipUI.openDeleteModal(code, async (targetCode) => {
        await window.SnipAPI.deleteLink(targetCode);
        if (typeof window.SnipToast === 'function') {
          window.SnipToast(`Deleted /${targetCode}`, 'success');
        }
        currentPage = 1;
        await loadLinks();
      });
    }
  });

  function startPlaceholderTyping() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const samples = [
      'https://github.com/nodejs/node/releases',
      'https://developer.mozilla.org/en-US/docs/Web',
      'https://expressjs.com/en/guide/routing.html',
    ];
    let sampleIdx = 0;
    let charIdx = samples[0].length;
    let deleting = true;

    setInterval(() => {
      if (document.activeElement === urlInput || urlInput.value.length > 0) {
        return;
      }
      const target = samples[sampleIdx];
      if (deleting) {
        charIdx = Math.max(8, charIdx - 2);
        if (charIdx <= 8) {
          deleting = false;
          sampleIdx = (sampleIdx + 1) % samples.length;
        }
      } else {
        charIdx = Math.min(target.length, charIdx + 1);
        if (charIdx >= target.length) {
          deleting = true;
        }
      }
      urlInput.setAttribute('placeholder', samples[sampleIdx].slice(0, charIdx));
    }, 85);
  }

  startPlaceholderTyping();
  loadLinks();

  if (window.lucide) {
    window.lucide.createIcons();
  }
})();
