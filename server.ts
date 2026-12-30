import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enrichGameMetadata } from './server/scraper.ts';
import type { EnrichGameRequest } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/enrich-game', async (req, res) => {
    try {
      const body = req.body as Partial<EnrichGameRequest>;
      if (!body || typeof body.name !== 'string' || !body.name.trim()) {
        res.status(400).json({ error: 'Missing required game name.' });
        return;
      }

      const result = await enrichGameMetadata({
        name: body.name,
        platform: typeof body.platform === 'string' ? body.platform : '',
        store: typeof body.store === 'string' ? body.store : undefined,
        needDevelopers: Boolean(body.needDevelopers),
        needPublishers: Boolean(body.needPublishers),
        deepSearch: Boolean(body.deepSearch),
      });

      res.json(result);
    } catch (error) {
      console.error('Error in /api/enrich-game:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Automated lookup failed.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GameSheet Enricher server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
