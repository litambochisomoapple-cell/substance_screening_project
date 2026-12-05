// hooks/queries.js - read hooks. Each one knows its cache key and freshness rule,
// so pages just call useAlerts() and never think about caching.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../context/ServicesContext';
import { qk } from '../lib/queryKeys';
import { STALE } from '../lib/queryClient';

export function useStats() {
  const api = useApi();
  return useQuery({
    queryKey: qk.stats,
    queryFn: api.stats.overview,
    staleTime: STALE.live,
    refetchInterval: 60_000, // device online/offline changes without an event
  });
}

export function useStations() {
  const api = useApi();
  return useQuery({ queryKey: qk.stations, queryFn: api.stations.list, staleTime: STALE.static });
}

export function useInspections(params) {
  const api = useApi();
  return useQuery({
    queryKey: qk.inspections.list(params),
    queryFn: () => api.inspections.list(params),
    placeholderData: keepPreviousData, // keep the old page visible while the next one loads
  });
}

export function useInspection(id) {
  const api = useApi();
  return useQuery({
    queryKey: qk.inspections.detail(id),
    queryFn: () => api.inspections.get(id),
    enabled: Boolean(id),
  });
}

// Warm the cache when the pointer hovers a row, so opening it feels instant.
export function usePrefetchInspection() {
  const api = useApi();
  const queryClient = useQueryClient();
  return (id) => queryClient.prefetchQuery({
    queryKey: qk.inspections.detail(id),
    queryFn: () => api.inspections.get(id),
    staleTime: STALE.normal,
  });
}

export function useMapPoints() {
  const api = useApi();
  return useQuery({ queryKey: qk.inspections.map, queryFn: () => api.inspections.map(400) });
}

export function useEvidenceVerification(id, enabled) {
  const api = useApi();
  return useQuery({
    queryKey: qk.verify(id),
    queryFn: () => api.evidence.verify(id),
    enabled: Boolean(id) && enabled,
    staleTime: 0, // integrity checks must always be fresh
    gcTime: 0,
  });
}

export function useAlerts(params) {
  const api = useApi();
  return useQuery({
    queryKey: qk.alerts.list(params),
    queryFn: () => api.alerts.list(params),
    placeholderData: keepPreviousData,
  });
}

export function useDevices() {
  const api = useApi();
  return useQuery({ queryKey: qk.devices, queryFn: api.devices.list, staleTime: STALE.live, refetchInterval: 30_000 });
}

export function useUsers(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: qk.users, queryFn: api.users.list, staleTime: STALE.slow, enabled });
}

export function useModelEvaluation() {
  const api = useApi();
  return useQuery({ queryKey: qk.models.evaluation, queryFn: api.models.evaluation, staleTime: STALE.slow });
}

export function useModelTraining() {
  const api = useApi();
  return useQuery({ queryKey: qk.models.training, queryFn: api.models.training, staleTime: STALE.static, retry: false });
}

export function useAuditLog(params) {
  const api = useApi();
  return useQuery({
    queryKey: qk.audit(params),
    queryFn: () => api.audit.list(params),
    placeholderData: keepPreviousData,
  });
}

export function useHealth() {
  const api = useApi();
  return useQuery({ queryKey: qk.health, queryFn: api.health, staleTime: 30_000, refetchInterval: 30_000 });
}

// Live readings for one device. Filled by socket "reading" events (SocketContext).
// The first load pulls the readings already stored for the running inspection.
export function useLiveReadings(deviceUid, inspectionId) {
  const api = useApi();
  return useQuery({
    queryKey: qk.live(deviceUid),
    queryFn: async () => (inspectionId ? api.inspections.readings(inspectionId) : []),
    enabled: Boolean(deviceUid),
    staleTime: Infinity,
    gcTime: 5 * 60 * 1000,
  });
}
