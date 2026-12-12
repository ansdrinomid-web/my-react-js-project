import { getLaws } from '../server/services.js';
import { createVercelHandler } from '../server/vercelHandler.js';

export default createVercelHandler(
  (_query, { forceRefresh }) => getLaws({ forceRefresh }),
  { cacheSeconds: 600, staleSeconds: 3600 }
);
