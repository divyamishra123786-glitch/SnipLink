const path = require('path');
const express = require('express');
const { getConfig } = require('./config');
const { createStorage } = require('./storage');
const { createLinksRouter } = require('./routes/links');
const { createRedirectRouter } = require('./routes/redirect');

/**
 * Create and configure the Express application.
 * Accepts optional overrides for testing (e.g., dataFile, baseUrl, rateLimitMax).
 */
function createApp(options = {}) {
  const config = getConfig(options);
  const storage = createStorage(config.dataFile);
  const app = express();

  app.locals.config = config;
  app.locals.storage = storage;

  // Parse JSON payloads with a strict 10kb limit
  app.use(express.json({ limit: '10kb' }));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
    });
  });

  // API routes
  app.use('/api/links', createLinksRouter(storage));

  // Serve static frontend assets from /public
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Short-link redirect handler (must come after API and static routes)
  app.use('/', createRedirectRouter(storage));

  return app;
}

module.exports = { createApp };
