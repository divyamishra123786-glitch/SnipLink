const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../src/app');
const { dispatchRequest } = require('./helpers/request');

describe('SnipLink API integration', () => {
  let tmpDir;
  let app;

  before(() => {
    process.env.NODE_ENV = 'test';
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sniplink-api-'));
    const dataFile = path.join(tmpDir, 'links.json');

    app = createApp({
      dataFile,
      baseUrl: 'https://snip.test',
      rateLimitMax: 100,
    });
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /health returns ok status', async () => {
    const res = await dispatchRequest(app, { url: '/health' });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptime, 'number');
  });

  it('creates a link with random code and rejects invalid/private URLs', async () => {
    const res = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': 'owner-alpha',
      },
      body: { url: 'https://example.com/docs' },
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.code.length, 6);
    assert.equal(data.shortUrl, `https://snip.test/${data.code}`);

    const badRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: { 'Content-Type': 'application/json' },
      body: { url: 'http://127.0.0.1:9000/secret' },
    });
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.equal(badBody.error.code, 'PRIVATE_URL_BLOCKED');
  });

  it('creates custom alias, rejects case-insensitive duplicate, redirects and tracks stats', async () => {
    const createRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': 'owner-alpha',
      },
      body: {
        url: 'https://nodejs.org/en',
        alias: 'NodeDocs',
      },
    });
    assert.equal(createRes.status, 201);

    const dupRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: { 'Content-Type': 'application/json' },
      body: {
        url: 'https://nodejs.org/en',
        alias: 'nodedocs',
      },
    });
    assert.equal(dupRes.status, 409);
    const dupBody = await dupRes.json();
    assert.equal(dupBody.error.code, 'ALIAS_TAKEN');

    const redirRes = await dispatchRequest(app, {
      url: '/NodeDocs',
      headers: {
        Referer: 'https://github.com/trending',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
      },
    });
    assert.equal(redirRes.status, 302);
    assert.equal(redirRes.headers.get('location'), 'https://nodejs.org/en');

    const statsRes = await dispatchRequest(app, { url: '/api/links/NodeDocs/stats' });
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.totalClicks, 1);
    assert.equal(stats.clicksPerDay.length, 14);
    assert.equal(stats.topReferrers[0].referrer, 'github.com');
    assert.equal(stats.deviceBreakdown.mobile, 1);

    const qrRes = await dispatchRequest(app, { url: '/api/links/NodeDocs/qr' });
    assert.equal(qrRes.status, 200);
    assert.match(qrRes.headers.get('content-type'), /image\/svg\+xml/);
    const svg = await qrRes.text();
    assert.ok(svg.includes('<svg'));
  });

  it('returns 404 for unknown code and 410 for expired link', async () => {
    const notFound = await dispatchRequest(app, { url: '/does-not-exist' });
    assert.equal(notFound.status, 404);
    assert.match(notFound.headers.get('content-type'), /text\/html/);

    const createRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: { 'Content-Type': 'application/json' },
      body: {
        url: 'https://example.org',
        alias: 'shortlived',
        expiresInDays: 0.00000001,
      },
    });
    assert.equal(createRes.status, 201);

    await new Promise((r) => setTimeout(r, 25));

    const expiredRes = await dispatchRequest(app, { url: '/shortlived' });
    assert.equal(expiredRes.status, 410);
    assert.match(expiredRes.headers.get('content-type'), /text\/html/);
  });

  it('enforces ownership isolation on list and delete', async () => {
    const res = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/links',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': 'owner-one',
      },
      body: {
        url: 'https://example.net',
        alias: 'owned-by-one',
      },
    });
    assert.equal(res.status, 201);

    const listOne = await dispatchRequest(app, {
      url: '/api/links',
      headers: { 'X-Owner-Token': 'owner-one' },
    });
    const bodyOne = await listOne.json();
    assert.equal(bodyOne.links.some((l) => l.code === 'owned-by-one'), true);

    const listTwo = await dispatchRequest(app, {
      url: '/api/links',
      headers: { 'X-Owner-Token': 'owner-two' },
    });
    const bodyTwo = await listTwo.json();
    assert.equal(bodyTwo.links.length, 0);

    const delForbidden = await dispatchRequest(app, {
      method: 'DELETE',
      url: '/api/links/owned-by-one',
      headers: { 'X-Owner-Token': 'owner-two' },
    });
    assert.equal(delForbidden.status, 403);

    const delOk = await dispatchRequest(app, {
      method: 'DELETE',
      url: '/api/links/owned-by-one',
      headers: { 'X-Owner-Token': 'owner-one' },
    });
    assert.equal(delOk.status, 200);
    const delBody = await delOk.json();
    assert.equal(delBody.deleted, true);
  });

  it('enforces rate limit on POST /api/links and returns consistent error shape', async () => {
    const rlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sniplink-rl-'));
    const rlApp = createApp({
      dataFile: path.join(rlDir, 'links.json'),
      rateLimitMax: 2,
      rateLimitWindowMs: 60000,
    });

    try {
      for (let i = 0; i < 2; i += 1) {
        const ok = await dispatchRequest(rlApp, {
          method: 'POST',
          url: '/api/links',
          headers: { 'Content-Type': 'application/json' },
          body: { url: 'https://example.com' },
        });
        assert.equal(ok.status, 201);
      }

      const limited = await dispatchRequest(rlApp, {
        method: 'POST',
        url: '/api/links',
        headers: { 'Content-Type': 'application/json' },
        body: { url: 'https://example.com' },
      });
      assert.equal(limited.status, 429);
      const errBody = await limited.json();
      assert.equal(errBody.error.code, 'RATE_LIMITED');
      assert.equal(typeof errBody.error.message, 'string');

      const badJson = await dispatchRequest(rlApp, {
        method: 'POST',
        url: '/api/links',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad',
      });
      assert.equal(badJson.status, 400);
      const badJsonBody = await badJson.json();
      assert.equal(badJsonBody.error.code, 'INVALID_JSON');
    } finally {
      fs.rmSync(rlDir, { recursive: true, force: true });
    }
  });
});
