(function initUI(global) {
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
    modal.classList.remove('hidden');
    if (typeof global.SnipFocusTrap === 'function') {
      global.SnipFocusTrap(modal);
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('hidden');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach((el) => el.classList.add('hidden'));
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
