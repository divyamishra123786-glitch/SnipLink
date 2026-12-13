# SnipLink

A fast, terminal-inspired URL shortener with custom aliases, link expiry, SVG QR codes, and click analytics.

## Features

- **Instant URL Shortening**: Generates 6-character base62 short codes via `crypto.randomInt`, or accepts custom aliases (`3–30` characters).
- **Link Expiry**: Optional expiration (`1 day`, `7 days`, `30 days`, or custom days via API) returning a friendly `410 Gone` page once expired.
- **Click Analytics**: Tracks total clicks, 14-day daily click history, top referrer hosts, and device breakdown (`desktop`, `mobile`, `tablet`, `bot`) with a hand-written User-Agent parser.
- **SVG QR Codes**: Generates downloadable SVG QR codes for any short link.
- **Amber Terminal UI**: Monospace-forward dark default theme (`#0c0a07` + `#f59e0b` amber) with a light paper theme toggle, inline validation, keyboard shortcuts (`/`, `Enter`, `Esc`), and responsive mobile cards down to `320px`.
- **Safe JSON Storage**: Atomic temp-file-and-rename writes, serialized write queue, automatic corruption backup (`data/links.corrupt.json`), and a 1000-event click log cap with preserved aggregate counters.
- **Security Hardening**: `helmet` headers, 10 KB JSON body limit, per-IP rate limiting on link creation, SSRF/private-IP blocking, and anonymous `X-Owner-Token` isolation.

## Tech Stack

- **Backend**: Node.js (18+), Express, CommonJS (`require`)
- **Packages**: `express`, `helmet`, `express-rate-limit`, `qrcode`, `dotenv`
- **Storage**: Atomic JSON file (`data/links.json`) behind a swappable storage module (`src/storage.js`)
- **Frontend**: Vanilla HTML, CSS, and JavaScript (no frameworks, no build step), Google Fonts (`JetBrains Mono`, `Space Grotesk`), Lucide icons via CDN
- **Tests**: Built-in `node:test` and `node:assert/strict`

## Folder Structure

```text
SnipLink/
├── data/
│   └── .gitkeep
├── public/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   ├── api.js
│   │   ├── app.js
│   │   ├── chart.js
│   │   └── ui.js
│   └── index.html
├── src/
│   ├── routes/
│   │   ├── links.js
│   │   └── redirect.js
│   ├── utils/
│   │   ├── idGenerator.js
│   │   ├── ownerToken.js
│   │   ├── urlSafety.js
│   │   └── userAgent.js
│   ├── app.js
│   ├── config.js
│   ├── storage.js
│   └── validators.js
├── tests/
│   ├── helpers/
│   │   └── request.js
│   ├── api.test.js
│   ├── utils.test.js
│   └── validators.test.js
├── .env.example
├── .gitignore
├── LICENSE
├── package.json
├── README.md
└── server.js
```

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   ```

3. **Start the server**
   ```bash
   npm start
   ```
   For development with auto-reload:
   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

## Running Tests

```bash
npm test
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the HTTP server listens on |
| `BASE_URL` | `""` | Public base URL used to build `shortUrl` (e.g. `https://sniplink.onrender.com`) |
| `DATA_FILE` | `./data/links.json` | Path to the JSON storage file |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window in milliseconds (15 minutes) |
| `RATE_LIMIT_MAX` | `30` | Max `POST /api/links` requests per IP per window |

## API Reference

All error responses follow a consistent JSON structure:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable explanation."
  }
}
```

### `GET /health`

Check service health and uptime.

```bash
curl http://localhost:3000/health
```

```json
{
  "status": "ok",
  "uptime": 42
}
```

### `POST /api/links`

Create a shortened link. Rate-limited (default: 30 requests per 15 minutes per IP).

```bash
curl -X POST http://localhost:3000/api/links \
  -H "Content-Type: application/json" \
  -H "X-Owner-Token: my-browser-token" \
  -d '{"url":"https://nodejs.org/en","alias":"node-docs","expiresInDays":7}'
```

```json
{
  "code": "node-docs",
  "shortUrl": "http://localhost:3000/node-docs",
  "url": "https://nodejs.org/en",
  "createdAt": "2026-12-13T12:00:00.000Z",
  "expiresAt": "2026-12-20T12:00:00.000Z",
  "totalClicks": 0
}
```

### `GET /api/links`

List links owned by the caller's `X-Owner-Token` header. Supports `q`, `sort` (`newest` | `clicks`), `page`, and `limit`.

```bash
curl "http://localhost:3000/api/links?sort=clicks&page=1&limit=10" \
  -H "X-Owner-Token: my-browser-token"
```

```json
{
  "links": [
    {
      "code": "node-docs",
      "shortUrl": "http://localhost:3000/node-docs",
      "url": "https://nodejs.org/en",
      "createdAt": "2026-12-13T12:00:00.000Z",
      "expiresAt": "2026-12-20T12:00:00.000Z",
      "totalClicks": 3,
      "expired": false
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1,
    "hasMore": false
  }
}
```

### `GET /api/links/:code/stats`

Retrieve analytics for a link.

```bash
curl http://localhost:3000/api/links/node-docs/stats
```

```json
{
  "code": "node-docs",
  "shortUrl": "http://localhost:3000/node-docs",
  "url": "https://nodejs.org/en",
  "createdAt": "2026-12-13T12:00:00.000Z",
  "expiresAt": "2026-12-20T12:00:00.000Z",
  "expired": false,
  "totalClicks": 3,
  "clicksPerDay": [
    { "date": "2026-12-13", "clicks": 3 }
  ],
  "topReferrers": [
    { "referrer": "github.com", "clicks": 1 },
    { "referrer": "direct", "clicks": 2 }
  ],
  "deviceBreakdown": {
    "desktop": 1,
    "mobile": 1,
    "tablet": 0,
    "bot": 1
  }
}
```

### `GET /api/links/:code/qr`

Returns an `image/svg+xml` QR code for the short URL.

```bash
curl http://localhost:3000/api/links/node-docs/qr -o qr.svg
```

### `DELETE /api/links/:code`

Delete a link owned by the caller's `X-Owner-Token`.

```bash
curl -X DELETE http://localhost:3000/api/links/node-docs \
  -H "X-Owner-Token: my-browser-token"
```

```json
{
  "deleted": true,
  "code": "node-docs"
}
```

### `GET /:code`

Redirects (`302 Found`) to the destination URL and records the click. Returns `410 Gone` HTML if expired, or `404 Not Found` HTML if unknown.

## Security Notes

- **URL Safety**: Only `http:` and `https:` protocols are accepted (max 2048 chars). Self-referential URLs and private/loopback IP ranges (`localhost`, `127.x`, `10.x`, `192.168.x`, `172.16–31.x`, `169.254.x`, `::1`, `fe80::`, `fc00::/7`, and IPv4-mapped IPv6) are blocked.
- **Headers & Payloads**: `helmet` sets security headers including CSP; `express.json({ limit: '10kb' })` prevents oversized payloads.
- **Host Header Safety**: Short URLs are built from `BASE_URL` when configured rather than trusting `X-Forwarded-Host`.

## Honest Limitations

- **JSON File Storage**: Data is persisted in `data/links.json`. While writes are serialized and atomic, a local JSON file is not suited for high-concurrency multi-instance deployments.
- **Anonymous Ownership Token**: `X-Owner-Token` is a random token stored in `localStorage` and hashed with SHA-256 on the server. It provides casual per-browser isolation, **not real authentication**—clearing browser storage loses access to manage those links, and anyone with the token can manage them.
- **Ephemeral Hosting**: Free cloud tiers (such as Render's free web service) use ephemeral filesystems that reset on redeploy or sleep.

## Deployment on Render

1. Push this repository to GitHub.
2. Create a new **Web Service** on Render connected to the repo:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
3. Set environment variables:
   - `PORT`: `3000` (or Render's assigned port)
   - `BASE_URL`: `https://your-service-name.onrender.com`
4. **Warning**: On Render's free tier, local disk changes (`data/links.json`) are wiped when the instance restarts or redeploys. Attach a persistent disk or swap `src/storage.js` for a database for production use.

## Screenshots

| Dark Mode | Light Mode |
| --- | --- |
| ![SnipLink Dark Mode](assets/screenshot-dark.png) | ![SnipLink Light Mode](assets/screenshot-light.png) |

| Analytics Modal | Mobile (320px) |
| --- | --- |
| ![SnipLink Stats Modal](assets/screenshot-stats.png) | ![SnipLink Mobile View](assets/screenshot-mobile.png) |

## Future Improvements

- Swap `src/storage.js` for SQLite or PostgreSQL
- Optional user accounts / API keys for persistent link management
- Custom domain support and link editing

## Author

**Divya Mishra** — GitHub: [@divyamishra123786-glitch](https://github.com/divyamishra123786-glitch)
