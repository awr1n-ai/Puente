'use client';

import { useCallback, useEffect, useState } from 'react';
import { getBridge } from '@/lib/api/bridges';
import type { Bridge } from '@/types';

const STORAGE_KEY = 'puente_bridge_ids';

function getSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export function saveBridgeId(id: string): void {
  const ids = getSavedIds();
  if (!ids.includes(id)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([id, ...ids]));
  }
}

// Fetches all bridges whose IDs are saved in localStorage.
// This is a temporary workaround until Ayush adds GET /api/bridges?sender=:address.
export function useBridges() {
  const [bridges, setBridges] = useState<Bridge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ids = getSavedIds();
      if (ids.length === 0) {
        setBridges([]);
        return;
      }
      const results = await Promise.allSettled(ids.map(getBridge));
      const successful = results
        .filter((r): r is PromiseFulfilledResult<Bridge> => r.status === 'fulfilled')
        .map((r) => r.value);
      setBridges(successful.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bridges');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return { bridges, loading, error, refresh };
}
