import { getHealthStatus } from '../server/services.js';
import { createVercelHandler } from '../server/vercelHandler.js';

export default createVercelHandler(() => getHealthStatus(), { cacheSeconds: 0 });
