(function initChart(global) {
  /**
   * Render a 14-day clicks bar chart as plain SVG with growing bar animations.
   */
  function renderClicksBarChart(clicksPerDay) {
    const data = Array.isArray(clicksPerDay) ? clicksPerDay : [];
    const width = 600;
    const height = 190;
    const padLeft = 34;
    const padRight = 12;
    const padTop = 16;
    const padBottom = 30;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxClicks = Math.max(1, ...data.map((d) => d.clicks || 0));
    const slotW = data.length > 0 ? chartW / data.length : chartW;
    const barW = Math.max(10, Math.min(24, slotW * 0.62));

    const gridLines = [0, 0.5, 1].map((ratio) => {
      const y = padTop + chartH * (1 - ratio);
      const label = Math.round(maxClicks * ratio);
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" class="chart-grid-line" />
        <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" class="chart-axis-text">${label}</text>
      `;
    }).join('');

    const bars = data
      .map((item, index) => {
        const count = item.clicks || 0;
        const barH = count === 0 ? 2 : Math.max(4, (count / maxClicks) * chartH);
        const x = padLeft + index * slotW + (slotW - barW) / 2;
        const y = padTop + chartH - barH;
        const shortDate = (item.date || '').slice(5); // MM-DD
        const showLabel = index === 0 || index === 4 || index === 9 || index === data.length - 1;

        return `
          <g class="chart-bar-group">
            <rect
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="${barW.toFixed(1)}"
              height="${barH.toFixed(1)}"
              rx="2"
              class="chart-bar ${count === 0 ? 'chart-bar-zero' : ''}"
              style="animation-delay: ${index * 22}ms"
            >
              <title>${item.date}: ${count} click${count === 1 ? '' : 's'}</title>
            </rect>
            ${
              showLabel
                ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" class="chart-axis-text">${shortDate}</text>`
                : ''
            }
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" class="clicks-svg-chart" role="img" aria-label="14-day click history bar chart">
        ${gridLines}
        ${bars}
      </svg>
    `;
  }

  global.SnipChart = {
    renderClicksBarChart,
  };
})(window);
