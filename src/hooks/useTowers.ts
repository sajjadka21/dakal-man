import { useCallback, useRef, useState } from 'react';
import type { BoundingBox, TowerRecord } from '../types/tower';
import {
  clearTowerCache,
  fetchTowersInBounds,
  formatEndpointHost,
  isBboxTooLarge,
} from '../services/overpass';

export interface TowerFetchStatus {
  loading: boolean;
  error: string | null;
  lastEndpoint: string | null;
  fromCache: boolean;
  lastFetchedAt: number | null;
  lastAreaCount: number | null;
  areaTooLarge: boolean;
}

export function useTowers() {
  const [towersMap, setTowersMap] = useState<Map<string, TowerRecord>>(() => new Map());
  const [status, setStatus] = useState<TowerFetchStatus>({
    loading: false,
    error: null,
    lastEndpoint: null,
    fromCache: false,
    lastFetchedAt: null,
    lastAreaCount: null,
    areaTooLarge: false,
  });

  const abortRef = useRef<AbortController | null>(null);

  const fetchArea = useCallback(
    async (bbox: BoundingBox, options: { forceRefresh?: boolean; allowClamp?: boolean } = {}) => {
      if (!options.allowClamp && isBboxTooLarge(bbox)) {
        setStatus((prev) => ({
          ...prev,
          areaTooLarge: true,
          error: null,
        }));
        return;
      }

      // Cancel any ongoing request
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setStatus((prev) => ({
        ...prev,
        loading: true,
        error: null,
        areaTooLarge: false,
      }));

      try {
        const result = await fetchTowersInBounds(bbox, {
          signal: controller.signal,
          forceRefresh: options.forceRefresh,
        });

        setTowersMap((prev) => {
          const next = new Map(prev);
          for (const tower of result.towers) {
            next.set(tower.id, tower);
          }
          return next;
        });

        setStatus({
          loading: false,
          error: null,
          lastEndpoint: formatEndpointHost(result.endpoint),
          fromCache: result.fromCache,
          lastFetchedAt: result.fetchedAt,
          lastAreaCount: result.towers.length,
          areaTooLarge: false,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'دریافت اطلاعات از OpenStreetMap ناموفق بود.';
        setStatus((prev) => ({
          ...prev,
          loading: false,
          error: message,
        }));
      }
    },
    []
  );

  const clearAll = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    clearTowerCache();
    setTowersMap(new Map());
    setStatus({
      loading: false,
      error: null,
      lastEndpoint: null,
      fromCache: false,
      lastFetchedAt: null,
      lastAreaCount: null,
      areaTooLarge: false,
    });
  }, []);

  const dismissError = useCallback(() => {
    setStatus((prev) => ({ ...prev, error: null }));
  }, []);

  return {
    towers: Array.from(towersMap.values()),
    totalStored: towersMap.size,
    status,
    fetchArea,
    clearAll,
    dismissError,
  };
}
