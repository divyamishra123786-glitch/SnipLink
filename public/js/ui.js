(function initUI(global) {
  const THEME_KEY = 'sniplink_theme';
  let lastFocusedEl = null;

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    applyTheme(saved === 'light' ? 'light' : 'dark');

    const toggleBtn = document.getElementById('theme-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        applyTheme(current === 'light' ? 'dark' : 'light');
      });
    }
  }

  function showToast(message, type = 'info') {
    const region = document.getElementById('toast-region');
    if (!region) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    region.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-leave');
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  function setupFocusTrap(modal) {
    const focusables = modal.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    first.focus();

    if (modal.dataset.trapBound === '1') return;
    modal.dataset.trapBound = '1';

    modal.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || modal.classList.contains('hidden')) return;
      const currentFocusables = modal.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (currentFocusables.length === 0) return;
      const head = currentFocusables[0];
      const tail = currentFocusables[currentFocusables.length - 1];

      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault();
        head.focus();
      }
    });
  }

  global.SnipToast = showToast;
  global.SnipFocusTrap = setupFocusTrap;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatExpiry(isoString, expired) {
    if (!isoString) return 'Never';
    if (expired || new Date(isoString).getTime() <= Date.now()) {
      return '<span class="badge-expired">Expired</span>';
    }
    return formatRelativeDate(isoString);
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    lastFocusedEl = document.activeElement;
    modal.classList.remove('hidden');
    setupFocusTrap(modal);
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('hidden');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  function closeAllModals() {
    let closedAny = false;
    document.querySelectorAll('.modal-backdrop').forEach((el) => {
      if (!el.classList.contains('hidden')) {
        el.classList.add('hidden');
        closedAny = true;
      }
    });
    if (closedAny && lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  async function copyToClipboard(text, buttonEl) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }

    if (buttonEl) {
      const origHtml = buttonEl.innerHTML;
      buttonEl.classList.add('is-copied');
      buttonEl.innerHTML = '<i data-lucide="check"></i><span>Copied</span>';
      if (global.lucide) global.lucide.createIcons({ nodes: [buttonEl] });
      setTimeout(() => {
        buttonEl.classList.remove('is-copied');
        buttonEl.innerHTML = origHtml;
        if (global.lucide) global.lucide.createIcons({ nodes: [buttonEl] });
      }, 1500);
    }

    if (typeof global.SnipToast === 'function') {
      global.SnipToast('Copied to clipboard!', 'success');
    }
  }

  async function openQrModal(code, shortUrl) {
    const body = document.getElementById('qr-modal-body');
    body.innerHTML = '<p class="muted-text">Generating QR code...</p>';
    openModal('qr-modal');

    try {
      const qrUrl = global.SnipAPI.getQrUrl(code);
      const res = await fetch(qrUrl);
      if (!res.ok) throw new Error('Failed to load QR code');
      const svgText = await res.text();
      const blob = new Blob([svgText], { type: 'image/svg+xml' });
      const downloadHref = URL.createObjectURL(blob);

      body.innerHTML = `
        <div class="qr-frame">${svgText}</div>
        <div class="qr-code-label">${escapeHtml(shortUrl || `/${code}`)}</div>
        <a href="${downloadHref}" download="sniplink-${escapeHtml(code)}.svg" class="btn-primary qr-download-btn">
          <i data-lucide="download"></i>
          <span>Download SVG</span>
        </a>
      `;
      if (global.lucide) global.lucide.createIcons({ nodes: [body] });
    } catch (err) {
      body.innerHTML = `<p class="inline-error">${escapeHtml(err.message)}</p>`;
    }
  }

  function openDeleteModal(code, onConfirm) {
    const targetEl = document.getElementById('delete-target-code');
    const confirmBtn = document.getElementById('confirm-delete-btn');
    targetEl.textContent = `/${code}`;

    const freshBtn = confirmBtn.cloneNode(true);
    confirmBtn.parentNode.replaceChild(freshBtn, confirmBtn);

    freshBtn.addEventListener('click', async () => {
      freshBtn.disabled = true;
      freshBtn.textContent = 'Deleting...';
      try {
        await onConfirm(code);
        closeModal('delete-modal');
      } finally {
        freshBtn.disabled = false;
        freshBtn.textContent = 'Delete link';
      }
    });

    openModal('delete-modal');
  }

  async function openStatsModal(code) {
    const titleEl = document.getElementById('stats-modal-title');
    const body = document.getElementById('stats-modal-body');
    titleEl.textContent = `sniplink ~ stats /${code}`;
    body.innerHTML = '<p class="muted-text">Loading analytics...</p>';
    openModal('stats-modal');

    try {
      const stats = await global.SnipAPI.getStats(code);
      const chartSvg = global.SnipChart
        ? global.SnipChart.renderClicksBarChart(stats.clicksPerDay)
        : '';

      const referrersHtml =
        stats.topReferrers && stats.topReferrers.length > 0
          ? stats.topReferrers
              .map(
                (r) => `
                <li class="stat-list-item">
                  <span>${escapeHtml(r.referrer)}</span>
                  <strong>${Number(r.clicks)}</strong>
                </li>`
              )
              .join('')
          : '<li class="stat-list-empty">No referrer data yet</li>';

      const devices = stats.deviceBreakdown || {};
      const deviceRows = ['desktop', 'mobile', 'tablet', 'bot']
        .map(
          (key) => `
          <li class="stat-list-item">
            <span class="device-name">${key}</span>
            <strong>${Number(devices[key] || 0)}</strong>
          </li>`
        )
        .join('');

      body.innerHTML = `
        <div class="stats-header">
          <div class="stats-url-wrap">
            <a href="${escapeHtml(stats.shortUrl)}" target="_blank" rel="noopener noreferrer" class="short-link">${escapeHtml(stats.shortUrl)}</a>
            <div class="stats-dest" title="${escapeHtml(stats.url)}">${escapeHtml(stats.url)}</div>
          </div>
          <div class="stats-total-box">
            <span class="stats-total-label">TOTAL CLICKS</span>
            <span class="stats-total-num">${Number(stats.totalClicks || 0)}</span>
          </div>
        </div>

        <div class="stats-chart-card">
          <div class="stats-subhead">Last 14 days</div>
          ${chartSvg}
        </div>

        <div class="stats-grid">
          <div class="stats-panel">
            <div class="stats-subhead">Top referrers</div>
            <ul class="stat-list">${referrersHtml}</ul>
          </div>
          <div class="stats-panel">
            <div class="stats-subhead">Device breakdown</div>
            <ul class="stat-list">${deviceRows}</ul>
          </div>
        </div>
      `;
    } catch (err) {
      body.innerHTML = `<p class="inline-error">${escapeHtml(err.message)}</p>`;
    }
  }

  function renderLinksList(container, links, { animateNewest = false } = {}) {
    if (!links || links.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-prompt">&gt;_ 0 links found</div>
          <p>Paste a URL in the terminal above to create your first short link.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = links
      .map((link, idx) => {
        const slideClass = animateNewest && idx === 0 ? ' link-slide-in' : '';
        return `
        <tr class="link-row${slideClass}" data-code="${escapeHtml(link.code)}">
          <td data-label="Short URL" class="cell-short">
            <a href="${escapeHtml(link.shortUrl)}" target="_blank" rel="noopener noreferrer" class="short-link">
              /${escapeHtml(link.code)}
            </a>
          </td>
          <td data-label="Destination" class="cell-url">
            <span class="orig-url" title="${escapeHtml(link.url)}">${escapeHtml(link.url)}</span>
          </td>
          <td data-label="Clicks" class="cell-clicks">
            <span class="clicks-num">${Number(link.totalClicks || 0)}</span>
          </td>
          <td data-label="Created" class="cell-date">${formatRelativeDate(link.createdAt)}</td>
          <td data-label="Expires" class="cell-date">${formatExpiry(link.expiresAt, link.expired)}</td>
          <td data-label="Actions" class="cell-actions">
            <div class="row-actions">
              <button type="button" class="action-btn" data-action="copy" data-url="${escapeHtml(link.shortUrl)}" aria-label="Copy short URL for ${escapeHtml(link.code)}" title="Copy short URL">
                <i data-lucide="copy"></i>
              </button>
              <button type="button" class="action-btn" data-action="qr" data-code="${escapeHtml(link.code)}" data-url="${escapeHtml(link.shortUrl)}" aria-label="Show QR code for ${escapeHtml(link.code)}" title="QR Code">
                <i data-lucide="qr-code"></i>
              </button>
              <button type="button" class="action-btn" data-action="stats" data-code="${escapeHtml(link.code)}" aria-label="View stats for ${escapeHtml(link.code)}" title="Analytics">
                <i data-lucide="bar-chart-2"></i>
              </button>
              <button type="button" class="action-btn action-btn-danger" data-action="delete" data-code="${escapeHtml(link.code)}" aria-label="Delete ${escapeHtml(link.code)}" title="Delete link">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    container.innerHTML = `
      <table class="links-table">
        <thead>
          <tr>
            <th>Short</th>
            <th>Destination</th>
            <th>Clicks</th>
            <th>Created</th>
            <th>Expires</th>
            <th class="th-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;

    if (global.lucide) {
      global.lucide.createIcons({ nodes: [container] });
    }
  }

  // Modal close triggers (backdrop click + close buttons)
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.getAttribute('data-close-modal'));
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.add('hidden');
    }
  });

  // Global keyboard shortcuts: "/" focuses URL input, "Esc" closes modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
      return;
    }

    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const modalOpen = Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));
      if (!isTyping && !modalOpen) {
        const urlInput = document.getElementById('url-input');
        if (urlInput) {
          e.preventDefault();
          urlInput.focus();
        }
      }
    }
  });

  initTheme();

  global.SnipUI = {
    escapeHtml,
    formatRelativeDate,
    openModal,
    closeModal,
    closeAllModals,
    copyToClipboard,
    openQrModal,
    openDeleteModal,
    openStatsModal,
    renderLinksList,
  };
})(window);
