import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectChatbotRequest } from './src/lib/chatbotBlocker.ts';
import {
  fetchAndImportEnglishArticle,
  getPopularEnglishArticles,
  ImporterValidationError,
} from './src/lib/serverImporter.ts';
import {
  ServerAuthError,
  verifyBureaucratBearerToken,
} from './src/lib/serverAuth.ts';
import { detectWaybackRequest } from './src/lib/waybackGuard.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const FRAME_ANCESTORS_CSP =
  "base-uri 'self'; object-src 'none'; frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://ai.studio https://*.ai.studio https://makersuite.google.com";
const PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()';

const BLOCKED_CHATBOT_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow, noai, noimageai" />
    <title>403 Forbidden — Chatbot Access Blocked</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #fbf9f5;
        color: #1c1917;
        font-family: Georgia, "Times New Roman", serif;
      }
      main {
        max-width: 560px;
        width: 100%;
        background: #ffffff;
        border: 1px solid #e7e5e4;
        border-radius: 12px;
        padding: 32px;
      }
      .kicker {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #9a3412;
        margin-bottom: 10px;
      }
      h1 {
        margin: 0 0 14px;
        font-size: 28px;
        line-height: 1.2;
      }
      p {
        margin: 0;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #44403c;
      }
    </style>
  </head>
  <body>
    <main>
      <div class="kicker">HTTP 403 · Anti-Chatbot Shield</div>
      <h1>Chatbot access is prohibited</h1>
      <p>
        This Wiki-site blocks AI chatbots, automated link fetchers, and LLM crawlers from
        opening or retrieving its pages. Please open this URL directly in a standard web browser.
      </p>
    </main>
  </body>
</html>`;

const BLOCKED_WAYBACK_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noai, noimageai" />
    <meta name="ia_archiver" content="noindex, nofollow, noarchive, nosnippet" />
    <title>403 Forbidden — Wayback Machine Access Blocked</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #fbf9f5;
        color: #1c1917;
        font-family: Georgia, "Times New Roman", serif;
      }
      main {
        max-width: 560px;
        width: 100%;
        background: #ffffff;
        border: 1px solid #e7e5e4;
        border-radius: 12px;
        padding: 32px;
      }
      .kicker {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #9a3412;
        margin-bottom: 10px;
      }
      h1 {
        margin: 0 0 14px;
        font-size: 28px;
        line-height: 1.2;
      }
      p {
        margin: 0;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #44403c;
      }
    </style>
  </head>
  <body>
    <main>
      <div class="kicker">HTTP 403 · Pre-Extension Wayback Shield</div>
      <h1>Wayback Machine &amp; archive access is prohibited</h1>
      <p>
        This Wiki-site blocks the Wayback Machine, Internet Archive crawlers, and snapshot proxies
        before wiki extensions or content load. Please open this URL directly in a standard browser.
      </p>
    </main>
  </body>
</html>`;

function setBaselineSecurityHeaders(req: Request, res: Response): void {
  res.setHeader('Content-Security-Policy', FRAME_ANCESTORS_CSP);
  res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Origin-Agent-Cluster', '?1');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'X-Robots-Tag',
    req.path.startsWith('/api')
      ? 'noindex, nofollow, noarchive, noai, noimageai'
      : 'index, follow, noarchive, noai, noimageai, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  );
  if (!req.path.startsWith('/api')) {
    res.setHeader(
      'Link',
      '<https://wikimaker.wazzimagiygg.com/sitemap-index.xml>; rel="sitemap"'
    );
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (IS_PRODUCTION || req.secure || forwardedProto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

interface RateLimitBucket {
  timestamps: number[];
}

function createApiRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, RateLimitBucket>();
  const MAX_TRACKED_KEYS = 2000;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 128);
    const key = `${options.keyPrefix}:${clientIp}`;

    if (buckets.size > MAX_TRACKED_KEYS) {
      for (const [entryKey, bucket] of buckets) {
        bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
        if (bucket.timestamps.length === 0) {
          buckets.delete(entryKey);
        }
      }
      if (buckets.size > MAX_TRACKED_KEYS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }

    const existing = buckets.get(key) ?? { timestamps: [] };
    existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff);

    if (existing.timestamps.length >= options.maxRequests) {
      const oldestActive = existing.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestActive + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests from this client. Please wait before retrying.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    existing.timestamps.push(now);
    buckets.set(key, existing);
    next();
  };
}

const popularArticlesRateLimiter = createApiRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'popular-articles',
});

const importArticleRateLimiter = createApiRateLimiter({
  windowMs: 60_000,
  maxRequests: 12,
  keyPrefix: 'import-article',
});

function waybackProtectionMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Always allow health checks and explicit crawler/search discovery files
  if (
    req.path === '/healthz' ||
    req.path === '/api/health' ||
    req.path === '/robots.txt' ||
    req.path === '/ai.txt' ||
    req.path === '/llms.txt' ||
    req.path === '/sitemap.xml' ||
    req.path === '/sitemap-index.xml' ||
    req.path === '/opensearch.xml' ||
    req.path === '/feed.xml' ||
    req.path === '/humans.txt' ||
    req.path === '/site.webmanifest'
  ) {
    next();
    return;
  }

  const detection = detectWaybackRequest({
    headers: req.headers,
    url: req.originalUrl,
  });

  if (!detection.blocked) {
    next();
    return;
  }

  res.status(403);
  res.setHeader('X-Wayback-Access', 'blocked');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noai, noimageai');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Vary', 'User-Agent, Referer, Origin, Accept-Datetime');

  const acceptHeader = String(req.headers.accept || '').toLowerCase();
  if (acceptHeader.includes('text/html') || !acceptHeader) {
    res.type('text/html; charset=utf-8').send(BLOCKED_WAYBACK_HTML);
    return;
  }

  res.json({
    error: 'Wayback Machine and archive crawler access is prohibited on this Wiki-site.',
    code: 'WAYBACK_ACCESS_BLOCKED',
    reason: detection.reason,
  });
}

function antiChatbotMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Always permit explicit health-check probes and crawler/search discovery files
  if (
    req.path === '/healthz' ||
    req.path === '/api/health' ||
    req.path === '/robots.txt' ||
    req.path === '/ai.txt' ||
    req.path === '/llms.txt' ||
    req.path === '/sitemap.xml' ||
    req.path === '/sitemap-index.xml' ||
    req.path === '/opensearch.xml' ||
    req.path === '/feed.xml' ||
    req.path === '/humans.txt' ||
    req.path === '/site.webmanifest'
  ) {
    next();
    return;
  }

  const detection = detectChatbotRequest({
    headers: req.headers,
    url: req.originalUrl,
  });

  if (!detection.blocked) {
    next();
    return;
  }

  res.status(403);
  res.setHeader('X-Chatbot-Access', 'blocked');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noai, noimageai');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Vary', 'User-Agent, Referer, Origin');

  const acceptHeader = String(req.headers.accept || '').toLowerCase();
  if (acceptHeader.includes('text/html') || !acceptHeader) {
    res.type('text/html; charset=utf-8').send(BLOCKED_CHATBOT_HTML);
    return;
  }

  res.json({
    error: 'Chatbot and AI crawler access is prohibited on this Wiki-site.',
    code: 'CHATBOT_ACCESS_BLOCKED',
    reason: detection.reason,
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.use((req, res, next) => {
    setBaselineSecurityHeaders(req, res);
    next();
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Block Wayback Machine, archive proxies, and chatbots before Vite or static assets serve any wiki content or extensions
  app.use(waybackProtectionMiddleware);
  app.use(antiChatbotMiddleware);

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '32kb' }));
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
      res.status(400).json({
        error: 'Malformed JSON request body.',
        code: 'INVALID_JSON',
      });
      return;
    }
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      res.status(413).json({
        error: 'Request payload exceeds the 32 KB limit.',
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }
    next(err);
  });

  app.get('/api/popular-english-articles', popularArticlesRateLimiter, async (req, res) => {
    try {
      await verifyBureaucratBearerToken(req.headers.authorization);
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const data = await getPopularEnglishArticles(forceRefresh);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        items: data.items,
        fetchedAt: data.fetchedAt,
        cached: data.cached,
        wikipediaExcluded: true,
        bureaucratOnly: true,
        certifiedOnly: true,
      });
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      const message =
        error instanceof ImporterValidationError
          ? error.message
          : 'Failed to load popular English articles from upstream sources.';
      res.status(502).json({
        error: message,
        code: 'FEED_FETCH_FAILED',
      });
    }
  });

  app.post('/api/import-article', importArticleRateLimiter, async (req, res) => {
    try {
      const bureaucrat = await verifyBureaucratBearerToken(req.headers.authorization);
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({
          error: 'A JSON object payload is required.',
          code: 'INVALID_BODY',
        });
        return;
      }
      const rawUrl = typeof req.body.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({
          error: 'Article URL is required.',
          code: 'MISSING_URL',
        });
        return;
      }

      const imported = await fetchAndImportEnglishArticle(rawUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ...imported,
        certifiedOnly: true,
        certificationLevel: 'imported-certified',
        certifiedBy: bureaucrat.uid,
      });
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      if (error instanceof ImporterValidationError) {
        res.status(error.status).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      const fallbackMsg =
        error instanceof Error ? error.message : 'Unable to parse and import the target article.';
      const isWikiBlocked = /wikipedia|wikimedia/i.test(fallbackMsg);
      res.status(isWikiBlocked ? 400 : 502).json({
        error: fallbackMsg,
        code: isWikiBlocked ? 'WIKIPEDIA_BLOCKED' : 'IMPORT_FAILED',
      });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WazzimaGiygg Maker server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
