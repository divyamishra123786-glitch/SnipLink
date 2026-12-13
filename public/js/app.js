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

  let lastCreatedCode = null;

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

  if (window.lucide) {
    window.lucide.createIcons();
  }
})();
