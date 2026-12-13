const express = require('express');
const QRCode = require('qrcode');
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

function formatLinkSummary(req, link) {
  const isExpired = Boolean(link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now());
  return {
    code: link.code,
    shortUrl: buildShortUrl(req, link.code),
    url: link.url,
    createdAt: link.createdAt,
    expiresAt: link.expiresAt,
    totalClicks: link.totalClicks || 0,
    expired: isExpired,
  };
}

function createLinksRouter(storage) {
  const router = express.Router();

  // GET /api/links — List links owned by the caller's X-Owner-Token
  router.get('/', async (req, res, next) => {
    try {
      const ownerHash = getOwnerHash(req);
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const sort = req.query.sort === 'clicks' ? 'clicks' : 'newest';

      if (!ownerHash) {
        return res.json({
          links: [],
          pagination: { page, limit, total: 0, totalPages: 0, hasMore: false },
        });
      }

      const allLinks = await storage.getAll();
      let owned = allLinks.filter((link) => link.ownerHash === ownerHash);

      if (q) {
        owned = owned.filter(
          (link) =>
            link.code.toLowerCase().includes(q) ||
            link.url.toLowerCase().includes(q)
        );
      }

      owned.sort((a, b) => {
        if (sort === 'clicks') {
          const diff = (b.totalClicks || 0) - (a.totalClicks || 0);
          if (diff !== 0) return diff;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      const total = owned.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
      const offset = (page - 1) * limit;
      const paged = owned.slice(offset, offset + limit).map((link) => formatLinkSummary(req, link));

      return res.json({
        links: paged,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasMore: page < totalPages,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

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

  // GET /api/links/:code/stats — Return click analytics for a link
  router.get('/:code/stats', async (req, res, next) => {
    try {
      const link = await storage.findByCode(req.params.code);
      if (!link) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Link not found.' },
        });
      }

      const aggregates = link.aggregates || { referrers: {}, devices: {}, daily: {} };
      const dailyMap = aggregates.daily || {};

      // Build contiguous 14-day series (UTC YYYY-MM-DD) ending today
      const clicksPerDay = [];
      const now = new Date();
      for (let i = 13; i >= 0; i -= 1) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
        const key = d.toISOString().slice(0, 10);
        clicksPerDay.push({
          date: key,
          clicks: dailyMap[key] || 0,
        });
      }

      const topReferrers = Object.entries(aggregates.referrers || {})
        .map(([referrer, clicks]) => ({ referrer, clicks }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 10);

      const rawDevices = aggregates.devices || {};
      const deviceBreakdown = {
        desktop: rawDevices.desktop || 0,
        mobile: rawDevices.mobile || 0,
        tablet: rawDevices.tablet || 0,
        bot: rawDevices.bot || 0,
      };

      const isExpired = Boolean(link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now());

      return res.json({
        code: link.code,
        shortUrl: buildShortUrl(req, link.code),
        url: link.url,
        createdAt: link.createdAt,
        expiresAt: link.expiresAt,
        expired: isExpired,
        totalClicks: link.totalClicks || 0,
        clicksPerDay,
        topReferrers,
        deviceBreakdown,
      });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/links/:code/qr — Return an SVG QR code for the short URL
  router.get('/:code/qr', async (req, res, next) => {
    try {
      const link = await storage.findByCode(req.params.code);
      if (!link) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Link not found.' },
        });
      }

      const shortUrl = buildShortUrl(req, link.code);
      const svg = await QRCode.toString(shortUrl, {
        type: 'svg',
        margin: 2,
        width: 240,
        color: {
          dark: '#0c0a07',
          light: '#fbf6ea',
        },
      });

      res.set('Content-Type', 'image/svg+xml; charset=utf-8');
      res.set('Cache-Control', 'public, max-age=3600');
      return res.send(svg);
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/links/:code — Delete a link owned by the caller
  router.delete('/:code', async (req, res, next) => {
    try {
      const ownerHash = getOwnerHash(req);
      const link = await storage.findByCode(req.params.code);

      if (!link) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Link not found.' },
        });
      }

      if (!ownerHash || link.ownerHash !== ownerHash) {
        return res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'You do not have permission to delete this link.',
          },
        });
      }

      await storage.deleteByCode(link.code);
      return res.json({ deleted: true, code: link.code });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createLinksRouter, buildShortUrl };
