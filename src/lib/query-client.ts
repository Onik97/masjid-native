import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { storage } from './storage';

// Timetables cover a month ahead, so a cache this old still holds today's times offline.
const KEEP_FOR = 20 * 24 * 3600_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Mosques edit times a few times a month.
      staleTime: 30 * 60_000,
      gcTime: KEEP_FOR,
      // A 4xx won't change on a retry, and Masjidbox refuses a 429 retried before its Retry-After.
      retry: (failures, error) => {
        const status = (error as { status?: number }).status;
        return failures < 3 && !(status && status < 500);
      },
    },
  },
});

export const persistOptions = {
  persister: createSyncStoragePersister({ storage, key: 'query-cache' }),
  maxAge: KEEP_FOR,
  // Changed when a cached shape changes, so an update never reads the old one.
  buster: 'masjidbox-v1',
};

// React Native has no window focus: refetch stale queries whenever the app comes back to the foreground.
AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
