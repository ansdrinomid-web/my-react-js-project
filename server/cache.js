class MemoryCache {
  constructor() {
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      return null;
    }
    return entry;
  }

  getStale(key) {
    return this.store.get(key) || null;
  }

  set(key, data, ttlMs) {
    const now = Date.now();
    const entry = {
      data,
      fetchedAt: now,
      expiresAt: now + ttlMs,
      ttlMs,
    };
    this.store.set(key, entry);
    return entry;
  }

  stats() {
    const result = {};
    for (const [k, v] of this.store.entries()) {
      result[k] = {
        fetchedAt: new Date(v.fetchedAt).toISOString(),
        expiresAt: new Date(v.expiresAt).toISOString(),
        isExpired: Date.now() > v.expiresAt,
      };
    }
    return result;
  }
}

export const cache = new MemoryCache();
