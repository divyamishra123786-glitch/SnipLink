const crypto = require('crypto');
const { RESERVED_ALIASES } = require('../validators');

const BASE62_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DEFAULT_CODE_LENGTH = 6;

/**
 * Generate a random base62 short code using crypto.randomInt.
 */
function generateCode(length = DEFAULT_CODE_LENGTH) {
  let result = '';
  for (let i = 0; i < length; i += 1) {
    const index = crypto.randomInt(0, BASE62_ALPHABET.length);
    result += BASE62_ALPHABET[index];
  }
  return result;
}

/**
 * Generate a unique short code that does not collide with existing links
 * or reserved route names.
 */
async function generateUniqueCode(existsFn, length = DEFAULT_CODE_LENGTH, maxAttempts = 10) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = generateCode(length);
    if (RESERVED_ALIASES.has(candidate.toLowerCase())) {
      continue;
    }
    const existing = await existsFn(candidate);
    if (!existing) {
      return candidate;
    }
  }
  const err = new Error('Failed to generate a unique short code. Please try again.');
  err.status = 500;
  err.code = 'CODE_GENERATION_FAILED';
  throw err;
}

module.exports = {
  BASE62_ALPHABET,
  DEFAULT_CODE_LENGTH,
  generateCode,
  generateUniqueCode,
};
