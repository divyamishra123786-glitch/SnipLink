const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { generateCode, generateUniqueCode, BASE62_ALPHABET } = require('../src/utils/idGenerator');
const { parseUserAgent } = require('../src/utils/userAgent');
const { createStorage } = require('../src/storage');

describe('idGenerator', () => {
  it('generates 6-character base62 codes', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateCode();
      assert.equal(code.length, 6);
      for (const ch of code) {
        assert.ok(BASE62_ALPHABET.includes(ch));
      }
    }
  });

  it('retries on collision and returns a unique code', async () => {
    let calls = 0;
    const code = await generateUniqueCode(async () => {
      calls += 1;
      return calls <= 2 ? { code: 'taken' } : null;
    });
    assert.equal(code.length, 6);
    assert.equal(calls, 3);
  });
});

describe('parseUserAgent', () => {
  it('classifies desktop, mobile, tablet, and bot user agents', () => {
    assert.equal(
      parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0'),
      'desktop'
    );
    assert.equal(
      parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148'),
      'mobile'
    );
    assert.equal(
      parseUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36'),
      'mobile'
    );
    assert.equal(
      parseUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15'),
      'tablet'
    );
    assert.equal(
      parseUserAgent('Mozilla/5.0 (Linux; Android 13; SM-T870) AppleWebKit/537.36'),
      'tablet'
    );
    assert.equal(parseUserAgent('curl/8.4.0'), 'bot');
    assert.equal(parseUserAgent('Googlebot/2.1 (+http://www.google.com/bot.html)'), 'bot');
    assert.equal(parseUserAgent(''), 'desktop');
  });
});

describe('storage', () => {
  it('recovers from corrupted links.json by backing it up', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sniplink-store-'));
    const dataFile = path.join(tmpDir, 'links.json');
    fs.writeFileSync(dataFile, '{ invalid json !!!', 'utf8');

    const storage = createStorage(dataFile);
    const links = await storage.getAll();
    assert.deepEqual(links, []);

    const corruptBackup = path.join(tmpDir, 'links.corrupt.json');
    assert.equal(fs.existsSync(corruptBackup), true);
    assert.equal(fs.readFileSync(corruptBackup, 'utf8'), '{ invalid json !!!');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('caps stored click events at 1000 while keeping totalClicks accurate', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sniplink-cap-'));
    const dataFile = path.join(tmpDir, 'links.json');
    const storage = createStorage(dataFile);

    await storage.create({
      code: 'cap123',
      url: 'https://example.com',
      createdAt: new Date().toISOString(),
      expiresAt: null,
      ownerHash: null,
      totalClicks: 0,
      clicks: [],
      aggregates: { referrers: {}, devices: {}, daily: {} },
    });

    for (let i = 0; i < 1005; i += 1) {
      await storage.recordClick('cap123', {
        ts: '2026-12-13T10:00:00.000Z',
        referrer: 'direct',
        device: 'desktop',
      });
    }

    const updated = await storage.findByCode('cap123');
    assert.equal(updated.totalClicks, 1005);
    assert.equal(updated.clicks.length, 1000);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
