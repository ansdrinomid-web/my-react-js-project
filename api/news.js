import { getNews } from '../server/services.js';
import { createVercelHandler } from '../server/vercelHandler.js';

export default createVercelHandler(
  (_query, { forceRefresh }) => getNews({ forceRefresh }),
  { cacheSeconds: 300, staleSeconds: 900 }
);
