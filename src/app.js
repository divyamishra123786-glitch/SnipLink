const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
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

  // Security headers via helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://unpkg.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
        },
      },
    })
  );

  // Parse JSON payloads with a strict 10kb limit
  app.use(express.json({ limit: '10kb' }));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
    });
  });

  // Rate limit link creation (POST /api/links)
  const createLinkLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many links created from this IP. Please try again later.',
        },
      });
    },
  });

  app.post('/api/links', createLinkLimiter);

  // API routes
  app.use('/api/links', createLinksRouter(storage));

  // Unknown API endpoints return consistent JSON 404
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  // Serve static frontend assets from /public
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Short-link redirect handler (must come after API and static routes)
  app.use('/', createRedirectRouter(storage));

  // Central error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      });
    }

    if (err.type === 'entity.too.large') {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds the 10kb limit.',
        },
      });
    }

    const status = err.status || 500;
    const code = err.code || 'INTERNAL_ERROR';
    const message = status >= 500 ? 'An unexpected server error occurred.' : err.message;

    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error(err);
    }

    return res.status(status).json({
      error: { code, message },
    });
  });

  return app;
}

module.exports = { createApp };
