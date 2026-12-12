function parseQuery(req) {
  if (req.query && typeof req.query === 'object') {
    return req.query;
  }
  const host = req.headers?.host || 'vercel.app';
  const parsed = new URL(req.url || '/', `https://${host}`);
  return Object.fromEntries(parsed.searchParams.entries());
}

export function createVercelHandler(handlerFn, { cacheSeconds = 300, staleSeconds = 600 } = {}) {
  return async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    if (req.method !== 'GET') {
      return res.status(405).json({ error: `Method ${req.method} ruxsat etilmagan` });
    }

    try {
      const query = parseQuery(req);
      const forceRefresh = query.refresh === 'true';
      const result = await handlerFn(query, { forceRefresh });

      if (result.status === 200 && !forceRefresh && !result.body?.isStale && cacheSeconds > 0) {
        res.setHeader(
          'Cache-Control',
          `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${staleSeconds}`
        );
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }

      return res.status(result.status).json(result.body);
    } catch (err) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(500).json({
        error: `Server ichki xatosi: ${err?.message || 'Noma’lum xatolik'}`,
      });
    }
  };
}
