import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createApp } from './server/app.ts';
import { isPostgresActive } from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `DNA Celeste server listening on http://localhost:${PORT} (storage: ${
        isPostgresActive() ? 'PostgreSQL via DATABASE_URL' : 'local JSON fallback'
      })`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
