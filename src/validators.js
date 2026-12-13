const { isPrivateOrLocalHost, isSelfReferentialUrl } = require('./utils/urlSafety');

const MAX_URL_LENGTH = 2048;
const ALIAS_REGEX = /^[a-zA-Z0-9_-]{3,30}$/;
const RESERVED_ALIASES = new Set([
  'api',
  'admin',
  'static',
  'assets',
  'health',
  'stats',
]);

/**
 * Validate and normalize a destination URL.
 * Returns { valid: true, url } or { valid: false, code, message }.
 */
function validateUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      valid: false,
      code: 'INVALID_URL',
      message: 'Please provide a URL to shorten.',
    };
  }

  const trimmed = rawUrl.trim();

  if (trimmed.length > MAX_URL_LENGTH) {
    return {
      valid: false,
      code: 'URL_TOO_LONG',
      message: `URL must be at most ${MAX_URL_LENGTH} characters.`,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      code: 'INVALID_URL',
      message: 'Please enter a valid URL starting with http:// or https://.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      code: 'UNSUPPORTED_PROTOCOL',
      message: 'Only http:// and https:// URLs are allowed.',
    };
  }

  if (!parsed.hostname) {
    return {
      valid: false,
      code: 'INVALID_URL',
      message: 'URL must include a valid hostname.',
    };
  }

  if (isSelfReferentialUrl(parsed, options.baseUrl)) {
    return {
      valid: false,
      code: 'SELF_REFERENTIAL_URL',
      message: 'Cannot shorten a URL that points back to this service.',
    };
  }

  if (isPrivateOrLocalHost(parsed.hostname)) {
    return {
      valid: false,
      code: 'PRIVATE_URL_BLOCKED',
      message: 'Localhost and private network addresses cannot be shortened.',
    };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validate an optional custom alias.
 * Returns { valid: true, alias: string | null } or { valid: false, code, message }.
 */
function validateAlias(rawAlias) {
  if (rawAlias === undefined || rawAlias === null || rawAlias === '') {
    return { valid: true, alias: null };
  }

  if (typeof rawAlias !== 'string') {
    return {
      valid: false,
      code: 'INVALID_ALIAS',
      message: 'Alias must be a string.',
    };
  }

  const trimmed = rawAlias.trim();
  if (!trimmed) {
    return { valid: true, alias: null };
  }

  if (!ALIAS_REGEX.test(trimmed)) {
    return {
      valid: false,
      code: 'INVALID_ALIAS',
      message: 'Alias must be 3-30 characters using only letters, numbers, hyphens, or underscores.',
    };
  }

  if (RESERVED_ALIASES.has(trimmed.toLowerCase())) {
    return {
      valid: false,
      code: 'RESERVED_ALIAS',
      message: `The alias "${trimmed}" is reserved and cannot be used.`,
    };
  }

  return { valid: true, alias: trimmed };
}

/**
 * Validate optional expiresInDays.
 * Returns { valid: true, expiresAt: string | null } or { valid: false, code, message }.
 */
function validateExpiry(rawExpiresInDays) {
  if (rawExpiresInDays === undefined || rawExpiresInDays === null || rawExpiresInDays === '') {
    return { valid: true, expiresAt: null };
  }

  const days = Number(rawExpiresInDays);
  if (!Number.isFinite(days) || days <= 0 || days > 3650) {
    return {
      valid: false,
      code: 'INVALID_EXPIRY',
      message: 'Expiry must be a positive number of days (up to 3650).',
    };
  }

  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  return { valid: true, expiresAt };
}

module.exports = {
  MAX_URL_LENGTH,
  RESERVED_ALIASES,
  validateUrl,
  validateAlias,
  validateExpiry,
};
