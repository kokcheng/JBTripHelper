import { useCallback, useEffect, useState } from 'react';
import { staticSnapshotProvider } from '../lib/snapshot';
import type { AppSnapshot } from '../types/snapshot';

export interface SnapshotHookResult {
  snapshot: AppSnapshot | null;
  loading: boolean;
  fromFallback: boolean;
  isOffline: boolean;
  refresh: () => void;
}

export function useSnapshot(): SnapshotHookResult {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [fromFallback, setFromFallback] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const load = useCallback(async () => {
    setLoading(true);
    const result = await staticSnapshotProvider.loadSnapshot();
    setSnapshot(result.snapshot);
    setFromFallback(result.fromFallback);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      void load();
    };
    const onOffline = () => setIsOffline(true);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [load]);

  return {
    snapshot,
    loading,
    fromFallback,
    isOffline,
    refresh: () => void load(),
  };
}
