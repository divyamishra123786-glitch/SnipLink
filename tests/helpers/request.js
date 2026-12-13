const { PassThrough } = require('stream');
const http = require('http');

/**
 * Dispatch an HTTP request directly to an Express app without opening a TCP socket.
 * Works cleanly in restricted sandboxes where loopback ports are blocked.
 */
function dispatchRequest(app, { method = 'GET', url = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';
    socket.encrypted = false;

    const req = new http.IncomingMessage(socket);
    req.method = method.toUpperCase();
    req.url = url;
    req.headers = {};

    for (const [k, v] of Object.entries(headers)) {
      req.headers[k.toLowerCase()] = v;
    }
    if (!req.headers.host) {
      req.headers.host = 'localhost:3000';
    }

    let rawBody = null;
    if (body !== null && body !== undefined) {
      rawBody = typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(JSON.stringify(body), 'utf8');
      if (!req.headers['content-type']) {
        req.headers['content-type'] = 'application/json';
      }
      req.headers['content-length'] = String(rawBody.length);
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      origEnd(chunk, encoding, cb);

      const text = Buffer.concat(chunks).toString('utf8');
      const outHeaders = {};
      for (const [k, v] of Object.entries(res.getHeaders())) {
        outHeaders[k.toLowerCase()] = v;
      }

      resolve({
        status: res.statusCode,
        headers: {
          get(name) {
            return outHeaders[name.toLowerCase()] ?? null;
          },
        },
        text: async () => text,
        json: async () => JSON.parse(text),
      });
    };

    res.on('error', reject);
    app(req, res);

    process.nextTick(() => {
      if (rawBody) {
        req.push(rawBody);
      }
      req.push(null);
    });
  });
}

module.exports = { dispatchRequest };
