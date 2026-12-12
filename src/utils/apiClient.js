const CACHE_PREFIX = 'myuz_api_cache_v1_';
const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i;

export function resolveApiUrl(path) {
  const rawPath = String(path || '');
  if (/^https?:\/\//i.test(rawPath)) {
    if (import.meta.env?.PROD && LOCALHOST_RE.test(rawPath)) {
      const parsed = new URL(rawPath);
      return `${parsed.pathname}${parsed.search}`;
    }
    return rawPath;
  }

  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const rawBase = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!rawBase) return normalizedPath;
  if (import.meta.env?.PROD && LOCALHOST_RE.test(rawBase)) {
    return normalizedPath;
  }
  return `${rawBase}${normalizedPath}`;
}

export function readClientCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeClientCache(key, data, ttlMs) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.error) {
    return null;
  }
  try {
    const now = Date.now();
    const entry = {
      data,
      savedAt: now,
      expiresAt: now + ttlMs,
    };
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    return entry;
  } catch {
    return null;
  }
}

function staleFallback(existing, msg) {
  if (!existing?.data) return null;
  return {
    data: existing.data,
    savedAt: existing.savedAt,
    fromClientCache: true,
    isStale: true,
    warning: `${msg}. Keshdagi oxirgi ma’lumot ko‘rsatilmoqda.`,
  };
}

export async function fetchLiveJson(
  url,
  cacheKey,
  ttlMs,
  { forceRefresh = false, signal, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS } = {}
) {
  const existing = readClientCache(cacheKey);
  if (!forceRefresh && existing && Date.now() < existing.expiresAt) {
    return {
      data: existing.data,
      savedAt: existing.savedAt,
      fromClientCache: true,
      isStale: false,
    };
  }

  const resolvedUrl = resolveApiUrl(url);
  const sep = resolvedUrl.includes('?') ? '&' : '?';
  const requestUrl = forceRefresh ? `${resolvedUrl}${sep}refresh=true` : resolvedUrl;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let response;
  try {
    response = await fetch(requestUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    if (err?.name === 'AbortError' && !timedOut) {
      throw err;
    }
    const msg = timedOut
      ? 'Server javobi kutish vaqti tugadi'
      : 'Tarmoq yoki server bilan bog‘lanishda xatolik yuz berdi';
    const fallback = staleFallback(existing, msg);
    if (fallback) return fallback;
    throw new Error(msg);
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }

  const rawText = await response.text();
  let body = null;
  try {
    body = rawText ? JSON.parse(rawText) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const msg =
      body?.error ||
      (response.status === 404
        ? 'API manzili topilmadi (HTTP 404)'
        : `Server xatosi (HTTP ${response.status})`);
    const fallback = staleFallback(existing, msg);
    if (fallback) return fallback;
    throw new Error(msg);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const msg = 'Serverdan kutilgan JSON ma’lumot olinmadi';
    const fallback = staleFallback(existing, msg);
    if (fallback) return fallback;
    throw new Error(msg);
  }

  writeClientCache(cacheKey, body, ttlMs);
  return {
    data: body,
    savedAt: Date.now(),
    fromClientCache: false,
    isStale: Boolean(body?.isStale),
    warning: body?.warning || null,
  };
}
