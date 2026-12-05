// lib/queryClient.js - client-side cache rules.
// Data is shown instantly from cache, then refreshed in the background when stale.
// Socket events (see SocketContext) mark the right entries stale the moment data changes,
// so we can use long stale times without showing old data.
import { QueryClient } from '@tanstack/react-query';

export const STALE = {
  static: 10 * 60 * 1000, // stations, model training info
  slow: 60 * 1000,        // users, devices, evaluation
  normal: 30 * 1000,      // lists and details
  live: 10 * 1000,        // overview counters
};

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE.normal,
        gcTime: 15 * 60 * 1000, // keep unused data 15 min so going "back" is instant
        refetchOnWindowFocus: true,
        // Retry network blips, but never 4xx answers (they will not fix themselves).
        retry: (count, err) => !(err?.status >= 400 && err?.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
}
