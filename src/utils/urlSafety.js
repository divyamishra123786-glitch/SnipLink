const net = require('net');

/**
 * Strip brackets from an IPv6 hostname (e.g. "[::1]" -> "::1").
 */
function stripIpv6Brackets(hostname) {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

/**
 * Check if an IPv4 address string falls in localhost or private/reserved ranges.
 */
function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = parts;
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 0) return true; // 0.0.0.0/8 current network
  return false;
}

/**
 * Check if an IPv6 address string is loopback, unspecified, link-local, or unique-local.
 */
function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fe80:')) return true; // link-local
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateIpv4(mapped);
    }
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIpv4(ipv4);
    }
  }
  return false;
}

/**
 * Check whether a hostname resolves syntactically to localhost or a private IP range.
 */
function isPrivateOrLocalHost(hostname) {
  const host = stripIpv6Brackets(String(hostname || '').toLowerCase());
  if (!host) return true;

  if (host === 'localhost' || host.endsWith('.localhost')) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return isPrivateIpv4(host);
  }
  if (ipVersion === 6) {
    return isPrivateIpv6(host);
  }

  return false;
}

/**
 * Check whether a target URL points back to the SnipLink service itself.
 */
function isSelfReferentialUrl(parsedUrl, serviceBaseUrl) {
  if (!serviceBaseUrl) return false;
  try {
    const serviceUrl = new URL(serviceBaseUrl);
    return parsedUrl.host.toLowerCase() === serviceUrl.host.toLowerCase();
  } catch {
    return false;
  }
}

module.exports = {
  isPrivateIpv4,
  isPrivateIpv6,
  isPrivateOrLocalHost,
  isSelfReferentialUrl,
};
