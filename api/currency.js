import { getCurrency } from '../server/services.js';
import { createVercelHandler } from '../server/vercelHandler.js';

export default createVercelHandler(
  (_query, { forceRefresh }) => getCurrency({ forceRefresh }),
  { cacheSeconds: 3600, staleSeconds: 86400 }
);
