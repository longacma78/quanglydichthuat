import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { closeDatabase, getDatabaseEngineInfo, initDatabase } from './server/config/database.ts';
import apiRouter from './server/routes/api.ts';
import { errorHandler } from './server/middleware/errors.ts';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  await initDatabase();
  const dbInfo = getDatabaseEngineInfo();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);
  app.use('/api', errorHandler);

  if (!isProd) {
    app.get('/manifest.webmanifest', (_req, res) => {
      const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.webmanifest');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(manifestPath);
    });
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.send(
        `self.addEventListener('install', () => self.skipWaiting());\n` +
          `self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));\n` +
          `self.addEventListener('fetch', () => {});\n`,
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-ws-client',
          enforce: 'post',
          transform(code, id) {
            if (/\/vite\/dist\/client\/client\.mjs(?:\?|$)/.test(id)) {
              const patched = code
                .replace('await wsTransport.connect(handlers);', 'return;')
                .replace('await wsTransport.disconnect();', 'return;')
                .replace('wsTransport.send(data);', 'return;');
              return { code: patched, map: null };
            }
            return undefined;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ success: false, code: 'ROUTE_NOT_FOUND', message: 'API không tồn tại.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `DịchHồSơ server listening on http://localhost:${PORT} [db=${dbInfo.mode}:${dbInfo.databaseName}]`,
    );
  });

  const shutdown = async () => {
    await closeDatabase();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
