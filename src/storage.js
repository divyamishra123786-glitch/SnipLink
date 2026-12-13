const fs = require('fs');
const path = require('path');

const MAX_STORED_CLICKS = 1000;

function createEmptyStore() {
  return { version: 1, links: [] };
}

/**
 * Create a JSON-file-backed storage instance with atomic writes,
 * a serialized write queue, and automatic corruption recovery.
 */
function createStorage(filePath) {
  const resolvedPath = path.resolve(filePath);
  const dirPath = path.dirname(resolvedPath);
  let writeQueue = Promise.resolve();

  async function ensureDir() {
    await fs.promises.mkdir(dirPath, { recursive: true });
  }

  async function writeAtomically(data) {
    await ensureDir();
    const tmpPath = `${resolvedPath}.${process.pid}.${Date.now()}.tmp`;
    const payload = JSON.stringify(data, null, 2);
    await fs.promises.writeFile(tmpPath, payload, 'utf8');
    await fs.promises.rename(tmpPath, resolvedPath);
  }

  async function readStore() {
    await ensureDir();
    try {
      const raw = await fs.promises.readFile(resolvedPath, 'utf8');
      if (!raw.trim()) {
        return createEmptyStore();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.links)) {
        throw new Error('Invalid store structure: missing links array');
      }
      return parsed;
    } catch (err) {
      if (err.code === 'ENOENT') {
        const empty = createEmptyStore();
        await writeAtomically(empty);
        return empty;
      }

      // Back up corrupted JSON file and start fresh
      const corruptPath = path.join(dirPath, 'links.corrupt.json');
      try {
        await fs.promises.copyFile(resolvedPath, corruptPath);
      } catch {
        // Ignore backup failure if file disappeared
      }
      const fresh = createEmptyStore();
      await writeAtomically(fresh);
      return fresh;
    }
  }

  /**
   * Serialize all mutating operations through a promise queue
   * so concurrent requests never clobber each other's writes.
   */
  function enqueueWrite(fn) {
    const next = writeQueue.then(fn, fn);
    writeQueue = next.catch(() => {});
    return next;
  }

  async function init() {
    await readStore();
  }

  async function getAll() {
    const store = await readStore();
    return store.links;
  }

  async function findByCode(code) {
    const target = String(code || '').toLowerCase();
    const store = await readStore();
    return store.links.find((link) => link.code.toLowerCase() === target) || null;
  }

  async function create(linkRecord) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const target = linkRecord.code.toLowerCase();
      const exists = store.links.some((item) => item.code.toLowerCase() === target);
      if (exists) {
        const err = new Error('Alias already in use');
        err.code = 'DUPLICATE_CODE';
        throw err;
      }
      store.links.unshift(linkRecord);
      await writeAtomically(store);
      return linkRecord;
    });
  }

  async function recordClick(code, clickEvent) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const target = String(code || '').toLowerCase();
      const link = store.links.find((item) => item.code.toLowerCase() === target);
      if (!link) return null;

      link.totalClicks = (link.totalClicks || 0) + 1;

      if (!link.aggregates) {
        link.aggregates = { referrers: {}, devices: {}, daily: {} };
      }
      const { referrers, devices, daily } = link.aggregates;

      const refKey = clickEvent.referrer || 'direct';
      referrers[refKey] = (referrers[refKey] || 0) + 1;

      const devKey = clickEvent.device || 'desktop';
      devices[devKey] = (devices[devKey] || 0) + 1;

      const dayKey = (clickEvent.ts || new Date().toISOString()).slice(0, 10);
      daily[dayKey] = (daily[dayKey] || 0) + 1;

      if (!Array.isArray(link.clicks)) {
        link.clicks = [];
      }
      link.clicks.push(clickEvent);
      if (link.clicks.length > MAX_STORED_CLICKS) {
        link.clicks = link.clicks.slice(link.clicks.length - MAX_STORED_CLICKS);
      }

      await writeAtomically(store);
      return link;
    });
  }

  async function deleteByCode(code) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const target = String(code || '').toLowerCase();
      const index = store.links.findIndex((item) => item.code.toLowerCase() === target);
      if (index === -1) return null;

      const [removed] = store.links.splice(index, 1);
      await writeAtomically(store);
      return removed;
    });
  }

  return {
    init,
    getAll,
    findByCode,
    create,
    recordClick,
    deleteByCode,
    MAX_STORED_CLICKS,
  };
}

module.exports = { createStorage, MAX_STORED_CLICKS };
