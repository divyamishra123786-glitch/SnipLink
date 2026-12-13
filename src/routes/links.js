const express = require('express');
const { validateUrl, validateAlias, validateExpiry } = require('../validators');
const { generateUniqueCode } = require('../utils/idGenerator');
const { getOwnerHash } = require('../utils/ownerToken');

/**
 * Build the public short URL using BASE_URL when configured,
 * falling back to the request's Host header without trusting X-Forwarded-Host.
 */
function buildShortUrl(req, code) {
  const { baseUrl, port } = req.app.locals.config;
  if (baseUrl) {
    return `${baseUrl}/${code}`;
  }
  const host = req.get('host') || `localhost:${port}`;
  return `${req.protocol}://${host}/${code}`;
}

function createLinksRouter(storage) {
  const router = express.Router();

  // POST /api/links — Create a new shortened link
  router.post('/', async (req, res, next) => {
    try {
      const { url, alias, expiresInDays } = req.body || {};
      const { baseUrl } = req.app.locals.config;
      const effectiveBase = baseUrl || `${req.protocol}://${req.get('host') || 'localhost'}`;

      const urlCheck = validateUrl(url, { baseUrl: effectiveBase });
      if (!urlCheck.valid) {
        return res.status(400).json({
          error: { code: urlCheck.code, message: urlCheck.message },
        });
      }

      const aliasCheck = validateAlias(alias);
      if (!aliasCheck.valid) {
        return res.status(400).json({
          error: { code: aliasCheck.code, message: aliasCheck.message },
        });
      }

      const expiryCheck = validateExpiry(expiresInDays);
      if (!expiryCheck.valid) {
        return res.status(400).json({
          error: { code: expiryCheck.code, message: expiryCheck.message },
        });
      }

      let code = aliasCheck.alias;
      if (code) {
        const existing = await storage.findByCode(code);
        if (existing) {
          return res.status(409).json({
            error: {
              code: 'ALIAS_TAKEN',
              message: `The alias "${code}" is already in use.`,
            },
          });
        }
      } else {
        code = await generateUniqueCode((candidate) => storage.findByCode(candidate));
      }

      const record = {
        code,
        url: urlCheck.url,
        createdAt: new Date().toISOString(),
        expiresAt: expiryCheck.expiresAt,
        ownerHash: getOwnerHash(req),
        totalClicks: 0,
        clicks: [],
        aggregates: {
          referrers: {},
          devices: {},
          daily: {},
        },
      };

      await storage.create(record);

      return res.status(201).json({
        code: record.code,
        shortUrl: buildShortUrl(req, record.code),
        url: record.url,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        totalClicks: record.totalClicks,
      });
    } catch (err) {
      if (err.code === 'DUPLICATE_CODE') {
        return res.status(409).json({
          error: { code: 'ALIAS_TAKEN', message: 'This alias is already in use.' },
        });
      }
      return next(err);
    }
  });

  return router;
}

module.exports = { createLinksRouter, buildShortUrl };
