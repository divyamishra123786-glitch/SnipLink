const express = require('express');
const { parseUserAgent } = require('../utils/userAgent');

/**
 * Extract the hostname from a Referer header, returning "direct" if absent or invalid.
 */
function parseReferrerHost(refererHeader) {
  if (!refererHeader || typeof refererHeader !== 'string') {
    return 'direct';
  }
  try {
    const parsed = new URL(refererHeader);
    return parsed.hostname ? parsed.hostname.toLowerCase() : 'direct';
  } catch {
    return 'direct';
  }
}

/**
 * Render a minimal, amber-terminal styled HTML error page for 404 / 410 responses.
 */
function renderStatusPage({ status, title, heading, message, code }) {
  const safeCode = String(code || '').replace(/[<>&"']/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${status} — ${title} | SnipLink</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0c0a07;
      color: #f3e9d2;
      font-family: 'JetBrains Mono', monospace;
      padding: 1.5rem;
    }
    .card {
      width: 100%;
      max-width: 520px;
      background: #14110c;
      border: 1px solid #2a2418;
      border-radius: 8px;
      overflow: hidden;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid #2a2418;
      font-size: 0.8rem;
      color: #8f8470;
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #2a2418; }
    .dot.amber { background: #f59e0b; }
    .body { padding: 1.75rem 1.5rem; }
    .code {
      display: inline-block;
      color: #f59e0b;
      font-size: 0.85rem;
      margin-bottom: 0.5rem;
    }
    h1 {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.75rem;
      margin-bottom: 0.75rem;
    }
    p {
      color: #8f8470;
      font-size: 0.9rem;
      line-height: 1.6;
      margin-bottom: 1.5rem;
    }
    a {
      display: inline-block;
      background: #f59e0b;
      color: #0c0a07;
      text-decoration: none;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 0.65rem 1.1rem;
      border-radius: 6px;
    }
    a:hover { filter: brightness(1.08); }
  </style>
</head>
<body>
  <main class="card">
    <div class="bar">
      <span class="dot amber"></span>
      <span class="dot"></span>
      <span class="dot"></span>
      <span>sniplink ~ /${safeCode}</span>
    </div>
    <div class="body">
      <div class="code">HTTP ${status}</div>
      <h1>${heading}</h1>
      <p>${message}</p>
      <a href="/">$ cd ~ (Back to SnipLink)</a>
    </div>
  </main>
</body>
</html>`;
}

function createRedirectRouter(storage) {
  const router = express.Router();

  router.get('/:code', async (req, res, next) => {
    try {
      const { code } = req.params;
      const link = await storage.findByCode(code);

      if (!link) {
        return res.status(404).type('html').send(
          renderStatusPage({
            status: 404,
            title: 'Link Not Found',
            heading: 'Short link not found',
            message: `No active link matches "/${code}". It may have been deleted or never existed.`,
            code,
          })
        );
      }

      if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
        return res.status(410).type('html').send(
          renderStatusPage({
            status: 410,
            title: 'Link Expired',
            heading: 'This short link has expired',
            message: `The link "/${link.code}" reached its expiration time and is no longer active.`,
            code: link.code,
          })
        );
      }

      const clickEvent = {
        ts: new Date().toISOString(),
        referrer: parseReferrerHost(req.get('referer')),
        device: parseUserAgent(req.get('user-agent')),
      };

      await storage.recordClick(link.code, clickEvent);

      return res.redirect(302, link.url);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createRedirectRouter, parseReferrerHost, renderStatusPage };
