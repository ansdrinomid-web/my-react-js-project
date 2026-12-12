import { getWeather } from '../server/services.js';
import { createVercelHandler } from '../server/vercelHandler.js';

export default createVercelHandler(
  (query, { forceRefresh }) => getWeather({ city: query.city, forceRefresh }),
  { cacheSeconds: 300, staleSeconds: 1800 }
);
