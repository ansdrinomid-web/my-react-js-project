import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLiveJson, readClientCache } from '../utils/apiClient';

export function useLiveData(url, cacheKey, ttlMs, { autoRefreshMs = ttlMs, enabled = true } = {}) {
  const initialCache = readClientCache(cacheKey);
  const [data, setData] = useState(() => initialCache?.data || null);
  const [loading, setLoading] = useState(() => enabled && !initialCache?.data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [warning, setWarning] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(() =>
    initialCache?.savedAt ? new Date(initialCache.savedAt) : null
  );
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const abortRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const cached = readClientCache(cacheKey);
    setData(cached?.data || null);
    setLastUpdated(cached?.savedAt ? new Date(cached.savedAt) : null);
    setLoading(enabled && !cached?.data);
    setError(null);
    setWarning(null);
  }, [cacheKey, enabled]);

  const load = useCallback(
    async (forceRefresh = false) => {
      if (!enabled) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++requestIdRef.current;

      const hasExisting = Boolean(readClientCache(cacheKey)?.data);
      if (forceRefresh || hasExisting) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchLiveJson(url, cacheKey, ttlMs, {
          forceRefresh,
          signal: controller.signal,
        });
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        setData(res.data);
        setWarning(res.warning || null);
        setLastUpdated(new Date(res.savedAt || Date.now()));
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        setError(err.message || 'Ma’lumotlarni yuklashda xatolik yuz berdi');
      } finally {
        if (mountedRef.current && reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [url, cacheKey, ttlMs, enabled]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (!enabled || !autoRefreshMs) return undefined;
    const timer = setInterval(() => {
      load(true);
    }, autoRefreshMs);
    return () => clearInterval(timer);
  }, [load, autoRefreshMs, enabled]);

  return {
    data,
    loading,
    refreshing,
    error,
    warning,
    lastUpdated,
    refresh: () => load(true),
  };
}
