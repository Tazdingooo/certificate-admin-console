import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createApiRouter } from './certificates.js';

/**
 * Build the Express app. Kept separate from the listener so tests/verification
 * can boot it on an ephemeral port without touching global state.
 */
export function createApp({ db, dbPath }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter(db, dbPath));

  // Static React build (produced by `npm run build`).
  const distDir = path.resolve('dist');
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
  }
  // SPA fallback for non-API GETs.
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
    return res
      .status(200)
      .send('Frontend not built yet. Run `npm run build` (or `./start.sh`).');
  });

  // Central error handler -> JSON, no stack leaks.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error('[error]', err);
    if (res.headersSent) return res.end();
    return res.status(500).json({ error: 'internal_error' });
  });

  return app;
}
