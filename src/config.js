const path = require('path');
require('dotenv').config();

function getConfig(overrides = {}) {
  const port = Number(overrides.port ?? process.env.PORT) || 3000;
  const rawBaseUrl = overrides.baseUrl ?? process.env.BASE_URL ?? '';
  const baseUrl = String(rawBaseUrl).trim().replace(/\/+$/, '');
  const dataFile = overrides.dataFile
    ?? process.env.DATA_FILE
    ?? path.join(__dirname, '..', 'data', 'links.json');

  const rateLimitWindowMs = Number(overrides.rateLimitWindowMs ?? process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
  const rateLimitMax = Number(overrides.rateLimitMax ?? process.env.RATE_LIMIT_MAX) || 30;

  return {
    port,
    baseUrl,
    dataFile,
    rateLimitWindowMs,
    rateLimitMax,
  };
}

module.exports = { getConfig };
