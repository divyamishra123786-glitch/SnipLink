const path = require('path');
const express = require('express');
const { getConfig } = require('./config');

/**
 * Create and configure the Express application.
 * Accepts optional overrides for testing (e.g., dataFile, baseUrl, rateLimitMax).
 */
function createApp(options = {}) {
  const config = getConfig(options);
  const app = express();

  app.locals.config = config;

  // Parse JSON payloads with a strict 10kb limit
  app.use(express.json({ limit: '10kb' }));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
    });
  });

  // Serve static frontend assets from /public
  app.use(express.static(path.join(__dirname, '..', 'public')));

  return app;
}

module.exports = { createApp };
