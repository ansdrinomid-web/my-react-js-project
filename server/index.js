import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCurrency, getHealthStatus, getLaws, getNews, getWeather } from './services.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  const result = getHealthStatus();
  res.status(result.status).json(result.body);
});

app.get('/api/weather', async (req, res) => {
  const result = await getWeather({
    city: req.query.city,
    forceRefresh: req.query.refresh === 'true',
  });
  res.status(result.status).json(result.body);
});

app.get('/api/currency', async (req, res) => {
  const result = await getCurrency({
    forceRefresh: req.query.refresh === 'true',
  });
  res.status(result.status).json(result.body);
});

app.get('/api/news', async (req, res) => {
  const result = await getNews({
    forceRefresh: req.query.refresh === 'true',
  });
  res.status(result.status).json(result.body);
});

app.get('/api/laws', async (req, res) => {
  const result = await getLaws({
    forceRefresh: req.query.refresh === 'true',
  });
  res.status(result.status).json(result.body);
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint topilmadi' });
});

// Serve built frontend in production if dist exists
if (process.env.NODE_ENV === 'production') {
  const distPath = path.resolve(__dirname, '../dist');
  app.use(express.static(distPath));
  app.use((_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  app.listen(PORT, () => {
    console.log(`MyUzbekistan API server running on http://localhost:${PORT}`);
  });
}

export default app;
