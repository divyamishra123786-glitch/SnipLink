const crypto = require('crypto');

/**
 * Extract and SHA-256 hash the X-Owner-Token header.
 * Returns null if no valid token header is present.
 */
function getOwnerHash(req) {
  const raw = req.get('x-owner-token');
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return crypto.createHash('sha256').update(trimmed).digest('hex');
}

module.exports = { getOwnerHash };
