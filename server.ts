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
  verifyUserBearerToken,
} from './src/lib/serverAuth.ts';
import {
  createTotpSetupForAccount,
  enrollTotpForAccount,
  getTotpStatusForAccount,
  verifyTotpForAccount,
} from './src/lib/serverTotp.ts';
import { detectWaybackRequest } from './src/lib/waybackGuard.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const FRAME_ANCESTORS_CSP =
  "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://ai.studio https://*.ai.studio https://makersuite.google.com";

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

function setBaselineSecurityHeaders(res: Response): void {
  res.setHeader('Content-Security-Policy', FRAME_ANCESTORS_CSP);
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noarchive, noai, noimageai');
}

function waybackProtectionMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Always allow health checks and explicit crawler policy files (robots.txt disallows ia_archiver)
  if (
    req.path === '/healthz' ||
    req.path === '/api/health' ||
    req.path === '/robots.txt' ||
    req.path === '/ai.txt' ||
    req.path === '/llms.txt'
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
  // Always permit explicit health-check probes and crawler policy files
  if (
    req.path === '/healthz' ||
    req.path === '/api/health' ||
    req.path === '/robots.txt' ||
    req.path === '/ai.txt' ||
    req.path === '/llms.txt'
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

  app.use((_req, res, next) => {
    setBaselineSecurityHeaders(res);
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

  app.use('/api', express.json({ limit: '32kb' }));

  app.get('/api/totp/status', async (req, res) => {
    try {
      const account = await verifyUserBearerToken(req.headers.authorization);
      const status = await getTotpStatusForAccount(account);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(status);
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      res.status(503).json({
        error: 'Failed to check Google Authenticator status.',
        code: 'TOTP_STATUS_FAILED',
      });
    }
  });

  app.post('/api/totp/setup', async (req, res) => {
    try {
      const account = await verifyUserBearerToken(req.headers.authorization);
      const setup = await createTotpSetupForAccount(account);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(setup);
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      res.status(503).json({
        error: 'Failed to generate Google Authenticator setup QR code.',
        code: 'TOTP_SETUP_FAILED',
      });
    }
  });

  app.post('/api/totp/enroll', async (req, res) => {
    try {
      const account = await verifyUserBearerToken(req.headers.authorization);
      const result = await enrollTotpForAccount(account, req.body?.setupToken, req.body?.code);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      res.status(503).json({
        error: 'Failed to activate Google Authenticator.',
        code: 'TOTP_ENROLL_FAILED',
      });
    }
  });

  app.post('/api/totp/verify', async (req, res) => {
    try {
      const account = await verifyUserBearerToken(req.headers.authorization);
      const result = await verifyTotpForAccount(account, req.body?.code);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ServerAuthError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      res.status(503).json({
        error: 'Failed to verify Google Authenticator code.',
        code: 'TOTP_VERIFY_FAILED',
      });
    }
  });

  app.get('/api/popular-english-articles', async (req, res) => {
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

  app.post('/api/import-article', async (req, res) => {
    try {
      const bureaucrat = await verifyBureaucratBearerToken(req.headers.authorization);
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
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
