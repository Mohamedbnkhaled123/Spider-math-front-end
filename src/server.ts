import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import compression from 'compression';
import http from 'node:http';
import https from 'node:https';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PERMISSIONS_POLICY_VALUE,
  buildServerCspDirectives,
  resolveAllowedHosts,
  resolveSafeApiProxyUrl,
  resolveStaticCacheControl,
  stripHopByHopHeaders,
} from './app/core/security/server-security.util';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');
const isProduction = process.env['NODE_ENV'] === 'production';
const API_PROXY_TIMEOUT_MS =
  Number(process.env['API_PROXY_TIMEOUT_MS']) > 0
    ? Number(process.env['API_PROXY_TIMEOUT_MS'])
    : 30_000;

const app = express();

// 1. Enable Gzip / Deflate response compression for HTML, JS, CSS, and JSON
app.use(compression({ threshold: 1024 }));

// 2. High-Grade Security Headers (HSTS, COOP, CSP, Permissions-Policy, X-Frame-Options, NoSniff, Referrer-Policy)
app.use((req, res, next) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  }
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', PERMISSIONS_POLICY_VALUE);
  res.setHeader('Content-Security-Policy', buildServerCspDirectives(req.path, isProduction));
  next();
});

const angularApp = new AngularNodeAppEngine({
  allowedHosts: resolveAllowedHosts({
    nodeEnv: process.env['NODE_ENV'],
    extraHosts: process.env['ALLOWED_HOSTS'],
    vercelUrl: process.env['VERCEL_URL'],
  }),
});

const backendBaseUrl = process.env['API_URL'] || 'http://localhost:5000';

/**
 * Hardened /api reverse proxy to the Express Backend API server.
 * Prevents Angular SSR from capturing /api routes, rejects protocol-relative `//`
 * path injection, strips hop-by-hop headers, supports both HTTP and HTTPS upstreams,
 * and enforces an upstream request timeout.
 */
app.use('/api', (clientReq, clientRes) => {
  const backendUrl = resolveSafeApiProxyUrl(clientReq.originalUrl, backendBaseUrl);
  if (!backendUrl) {
    clientRes.status(400).json({
      success: false,
      error: {
        code: 'INVALID_API_PROXY_PATH',
        message: 'Invalid API request path.',
      },
    });
    return;
  }

  const sanitizedReqHeaders = stripHopByHopHeaders(
    clientReq.headers as Record<string, string | string[] | undefined>
  );
  sanitizedReqHeaders['host'] = backendUrl.host;

  const transport = backendUrl.protocol === 'https:' ? https : http;
  let timedOut = false;

  const connector = transport.request(
    backendUrl,
    {
      method: clientReq.method,
      headers: sanitizedReqHeaders,
      timeout: API_PROXY_TIMEOUT_MS,
    },
    (backendRes) => {
      const sanitizedResHeaders = stripHopByHopHeaders(
        backendRes.headers as Record<string, string | string[] | undefined>
      );
      clientRes.writeHead(backendRes.statusCode || 500, sanitizedResHeaders);
      backendRes.on('error', () => {
        if (!clientRes.writableEnded) {
          clientRes.destroy();
        }
      });
      backendRes.on('aborted', () => {
        if (!clientRes.writableEnded) {
          clientRes.destroy();
        }
      });
      backendRes.pipe(clientRes, { end: true });
    }
  );

  connector.setTimeout(API_PROXY_TIMEOUT_MS, () => {
    timedOut = true;
    connector.destroy(new Error('Upstream API proxy timeout'));
  });

  connector.on('error', (err) => {
    console.error('[SSR Backend Proxy Error]:', err.message);
    if (!clientRes.headersSent) {
      if (timedOut) {
        clientRes.status(504).json({
          success: false,
          error: {
            code: 'GATEWAY_TIMEOUT_504',
            message: 'نعتذر، استغرق الاتصال بالخدمة وقتاً أطول من المعتاد. يرجى المحاولة مرة أخرى.',
          },
        });
      } else {
        clientRes.status(502).json({
          success: false,
          error: {
            code: 'SERVICE_UNAVAILABLE_502',
            message: 'نعتذر، حدث تعذر مؤقت في الاتصال بالخدمة. يرجى المحاولة بعد قليل أو التواصل مع الدعم الفني.',
          },
        });
      }
    } else if (!clientRes.writableEnded) {
      clientRes.destroy();
    }
  });

  clientRes.on('close', () => {
    if (!clientRes.writableEnded && !connector.destroyed) {
      connector.destroy();
    }
  });

  clientReq.on('error', () => {
    if (!connector.destroyed) {
      connector.destroy();
    }
  });

  clientReq.pipe(connector, { end: true });
});

/**
 * Serve static files from /browser with Cache-Control aligned to vercel.json.
 */
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      res.setHeader('Cache-Control', resolveStaticCacheControl(filePath));
    },
  }),
);

/**
 * Dev-server safeguard for Windows symlinked workspaces where `@angular/build`
 * can omit `styles.css`, `polyfills.js`, and `main.js` from Vite SSR HTML responses.
 * Strictly guarded to non-production Vite dev responses (`/@vite/client`).
 */
function ensureDevServerBundlesInjected(html: string): string {
  if (!html.includes('/@vite/client')) return html;
  let updated = html;
  if (!/<link\b[^>]*href=["']\/?styles(?:-[A-Za-z0-9_-]+)?\.css["']/i.test(updated)) {
    updated = updated.replace('</head>', '  <link rel="stylesheet" href="/styles.css">\n</head>');
  }
  const scripts: string[] = [];
  if (!/<script\b[^>]*src=["']\/?polyfills(?:-[A-Za-z0-9_-]+)?\.js["']/i.test(updated)) {
    scripts.push('  <script type="module" src="/polyfills.js"></script>');
  }
  if (!/<script\b[^>]*src=["']\/?main(?:-[A-Za-z0-9_-]+)?\.js["']/i.test(updated)) {
    scripts.push('  <script type="module" src="/main.js"></script>');
  }
  if (scripts.length > 0) {
    updated = updated.replace('</body>', `\n${scripts.join('\n')}\n</body>`);
  }
  return updated;
}

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) return next();
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        if (!headers.has('cache-control')) {
          headers.set('Cache-Control', 'private, no-cache');
        }
        if (!isProduction) {
          const rawHtml = await response.text();
          const patchedHtml = ensureDevServerBundlesInjected(rawHtml);
          if (patchedHtml !== rawHtml) {
            headers.delete('content-length');
          }
          const patched = new Response(patchedHtml, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
          return writeResponseToNodeResponse(patched, res);
        }
        const revalidated = new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
        return writeResponseToNodeResponse(revalidated, res);
      }
      return writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * Defaults to port 4200 to align with Google OAuth authorized origin.
 */
if (process.argv[1]?.includes('server.mjs')) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Spider Math Express SSR Production server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (dev-server and during build).
 */
export const reqHandler = createNodeRequestHandler(app);

export { app };
export default app;

