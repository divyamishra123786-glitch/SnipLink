const BOT_PATTERN =
  /bot|crawler|spider|slurp|mediapartners|facebookexternalhit|twitterbot|discordbot|slackbot|whatsapp|telegrambot|linkedinbot|pinterest|googlebot|bingbot|yandex|baiduspider|duckduckbot|curl|wget|python-requests|python-urllib|node-fetch|axios|postman|insomnia|lighthouse|headlesschrome/i;

const TABLET_PATTERN = /ipad|tablet|playbook|silk|kindle|gt-p|sm-t/i;
const MOBILE_PATTERN = /iphone|ipod|windows phone|blackberry|bb10|opera mini|iemobile|mobile/i;

/**
 * Parse a User-Agent string into one of: "bot", "tablet", "mobile", or "desktop".
 */
function parseUserAgent(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') {
    return 'desktop';
  }

  const ua = userAgent.trim();
  if (!ua) {
    return 'desktop';
  }

  if (BOT_PATTERN.test(ua)) {
    return 'bot';
  }

  if (TABLET_PATTERN.test(ua)) {
    return 'tablet';
  }

  // Android tablets typically omit "Mobile", whereas Android phones include it
  if (/android/i.test(ua)) {
    return /mobile/i.test(ua) ? 'mobile' : 'tablet';
  }

  if (MOBILE_PATTERN.test(ua)) {
    return 'mobile';
  }

  return 'desktop';
}

module.exports = { parseUserAgent };
