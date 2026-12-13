const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  validateUrl,
  validateAlias,
  validateExpiry,
  MAX_URL_LENGTH,
} = require('../src/validators');

describe('validateUrl', () => {
  it('accepts valid http and https URLs', () => {
    const res1 = validateUrl('https://example.com/path?a=1&b=2');
    assert.equal(res1.valid, true);
    assert.equal(res1.url, 'https://example.com/path?a=1&b=2');

    const res2 = validateUrl('http://developer.mozilla.org/en-US/');
    assert.equal(res2.valid, true);
  });

  it('rejects empty, malformed, and overly long URLs', () => {
    assert.equal(validateUrl('').valid, false);
    assert.equal(validateUrl(null).valid, false);
    assert.equal(validateUrl('not-a-url').valid, false);

    const longUrl = `https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`;
    const res = validateUrl(longUrl);
    assert.equal(res.valid, false);
    assert.equal(res.code, 'URL_TOO_LONG');
  });

  it('rejects non-http/https protocols', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'ftp://example.com/file',
    ]) {
      const res = validateUrl(bad);
      assert.equal(res.valid, false, `Expected ${bad} to be rejected`);
      assert.equal(res.code, 'UNSUPPORTED_PROTOCOL');
    }
  });

  it('blocks localhost and private IP ranges', () => {
    const blocked = [
      'http://localhost:3000/test',
      'http://sub.localhost/test',
      'http://127.0.0.1:8080',
      'http://127.255.0.1',
      'http://10.0.0.5',
      'http://192.168.1.1',
      'http://172.16.0.1',
      'http://172.31.255.254',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]:3000',
      'http://[::ffff:127.0.0.1]/',
    ];

    for (const target of blocked) {
      const res = validateUrl(target);
      assert.equal(res.valid, false, `Expected ${target} to be blocked`);
      assert.equal(res.code, 'PRIVATE_URL_BLOCKED');
    }

    // 172.32.x.x is public
    assert.equal(validateUrl('http://172.32.0.1').valid, true);
  });

  it('blocks self-referential URLs pointing back to the service', () => {
    const res = validateUrl('https://snip.example.com/abc123', {
      baseUrl: 'https://snip.example.com',
    });
    assert.equal(res.valid, false);
    assert.equal(res.code, 'SELF_REFERENTIAL_URL');
  });
});

describe('validateAlias', () => {
  it('accepts empty/omitted alias as null', () => {
    assert.deepEqual(validateAlias(undefined), { valid: true, alias: null });
    assert.deepEqual(validateAlias(''), { valid: true, alias: null });
  });

  it('accepts valid aliases with letters, digits, hyphens, underscores', () => {
    assert.deepEqual(validateAlias('my-Link_01'), {
      valid: true,
      alias: 'my-Link_01',
    });
  });

  it('rejects invalid lengths and characters', () => {
    assert.equal(validateAlias('ab').valid, false);
    assert.equal(validateAlias('a'.repeat(31)).valid, false);
    assert.equal(validateAlias('bad alias!').valid, false);
  });

  it('rejects reserved aliases case-insensitively', () => {
    for (const word of ['api', 'ADMIN', 'Static', 'assets', 'health', 'stats']) {
      const res = validateAlias(word);
      assert.equal(res.valid, false, `Expected "${word}" to be rejected`);
      assert.equal(res.code, 'RESERVED_ALIAS');
    }
  });
});

describe('validateExpiry', () => {
  it('accepts empty expiry and valid positive days', () => {
    assert.deepEqual(validateExpiry(undefined), { valid: true, expiresAt: null });
    const res = validateExpiry(7);
    assert.equal(res.valid, true);
    assert.ok(Date.parse(res.expiresAt) > Date.now());
  });

  it('rejects non-positive or excessive expiry values', () => {
    assert.equal(validateExpiry(0).valid, false);
    assert.equal(validateExpiry(-5).valid, false);
    assert.equal(validateExpiry('abc').valid, false);
    assert.equal(validateExpiry(9999).valid, false);
  });
});
