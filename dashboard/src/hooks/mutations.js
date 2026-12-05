// hooks/mutations.js - write hooks. Each one states which cached data it makes stale,
// so the UI refreshes exactly what changed and nothing else.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useApi } from '../context/ServicesContext';
import { qk } from '../lib/queryKeys';

function useApiMutation({ mutationFn, invalidate = [], success, onSuccess }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (data, vars) => {
      const keys = typeof invalidate === 'function' ? invalidate(data, vars) : invalidate;
      keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      if (success) toast.success(typeof success === 'function' ? success(data, vars) : success);
      onSuccess?.(data, vars, queryClient);
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useStartInspection() {
  const api = useApi();
  return useApiMutation({
    mutationFn: api.inspections.start,
    invalidate: [qk.inspections.all, qk.devices, qk.stats],
    success: (d) => `Inspection ${d.inspection_ref} started`,
    // Clear the device's live chart so it only shows this inspection.
    onSuccess: (d, _v, qc) => qc.setQueryData(qk.live(d.device_uid), []),
  });
}

export function useCompleteInspection() {
  const api = useApi();
  return useApiMutation({
    mutationFn: api.inspections.complete,
    invalidate: (_d, id) => [qk.inspections.all, qk.inspections.detail(id), qk.devices, qk.stats, qk.alerts.all],
  });
}

export function useCancelInspection() {
  const api = useApi();
  return useApiMutation({
    mutationFn: ({ id, reason }) => api.inspections.cancel(id, reason),
    invalidate: [qk.inspections.all, qk.devices, qk.stats],
    success: 'Inspection cancelled',
  });
}

export function useAddEvidence(inspectionId) {
  const api = useApi();
  return useApiMutation({
    mutationFn: (body) => api.inspections.addEvidence(inspectionId, body),
    invalidate: [qk.inspections.detail(inspectionId), qk.verify(inspectionId)],
    success: 'Chain-of-custody entry added',
  });
}

export function useAddLabResult(inspectionId) {
  const api = useApi();
  return useApiMutation({
    mutationFn: (body) => api.inspections.addLabResult(inspectionId, body),
    invalidate: [qk.inspections.all, qk.verify(inspectionId), qk.models.evaluation, qk.stats],
    success: 'Lab result recorded',
  });
}

export function useUpdateAlert() {
  const api = useApi();
  return useApiMutation({
    mutationFn: ({ id, status }) => api.alerts.update(id, status),
    invalidate: [qk.alerts.all, qk.stats, qk.inspections.all],
    success: (d) => `Alert #${d.id} ${d.status}`,
  });
}

export function useRegisterDevice() {
  const api = useApi();
  return useApiMutation({ mutationFn: api.devices.register, invalidate: [qk.devices] });
}

export function useUpdateDevice() {
  const api = useApi();
  return useApiMutation({
    mutationFn: ({ id, ...body }) => api.devices.update(id, body),
    invalidate: [qk.devices],
    success: 'Device updated',
  });
}

export function useRotateDeviceKey() {
  const api = useApi();
  return useApiMutation({ mutationFn: api.devices.rotateKey, invalidate: [qk.devices] });
}

export function useSaveUser() {
  const api = useApi();
  return useApiMutation({
    mutationFn: ({ id, ...body }) => (id ? api.users.update(id, body) : api.users.create(body)),
    invalidate: [qk.users],
    success: (_d, v) => (v.id ? 'User updated' : 'User created'),
  });
}

export function useSyncModel() {
  const api = useApi();
  return useApiMutation({
    mutationFn: api.models.sync,
    invalidate: [qk.models.all],
    success: (d) => `Active model metrics updated from the ML service (${d.algorithm})`,
  });
}

export function useChangePassword() {
  const api = useApi();
  return useApiMutation({ mutationFn: api.auth.changePassword, success: 'Password changed' });
}
