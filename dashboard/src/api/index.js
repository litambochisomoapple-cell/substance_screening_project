// api/index.js - one small service per backend resource (Interface Segregation:
// a page that only needs alerts never sees the user-management calls).
// Each service receives the http client, so tests or a mock backend can swap it.

const clean = (params) =>
  Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));

export function createApi(http) {
  return {
    auth: {
      login: (email, password) => http.post('/auth/login', { email, password }),
      me: () => http.get('/auth/me'),
      changePassword: (body) => http.post('/auth/change-password', body),
    },
    stats: {
      overview: () => http.get('/stats/overview'),
    },
    stations: {
      list: () => http.get('/stations'),
    },
    inspections: {
      list: (params) => http.get('/inspections', { params: clean(params) }),
      map: (limit = 400) => http.get('/inspections/map', { params: { limit } }),
      get: (id) => http.get(`/inspections/${id}`),
      readings: (id) => http.get(`/inspections/${id}/readings`),
      start: (body) => http.post('/inspections/start', body),
      complete: (id) => http.post(`/inspections/${id}/complete`),
      cancel: (id, reason) => http.post(`/inspections/${id}/cancel`, { reason }),
      addEvidence: (id, body) => http.post(`/inspections/${id}/evidence`, body),
      addLabResult: (id, body) => http.post(`/inspections/${id}/lab-result`, body),
    },
    evidence: {
      verify: (inspectionId) => http.get(`/evidence/${inspectionId}/verify`),
    },
    alerts: {
      list: (params) => http.get('/alerts', { params: clean(params) }),
      update: (id, status) => http.patch(`/alerts/${id}`, { status }),
    },
    devices: {
      list: () => http.get('/devices'),
      register: (body) => http.post('/devices', body),
      update: (id, body) => http.patch(`/devices/${id}`, body),
      rotateKey: (id) => http.post(`/devices/${id}/rotate-key`),
    },
    users: {
      list: () => http.get('/users'),
      create: (body) => http.post('/users', body),
      update: (id, body) => http.patch(`/users/${id}`, body),
    },
    models: {
      evaluation: () => http.get('/models/evaluation'),
      training: () => http.get('/models/training'),
      sync: () => http.post('/models/sync'),
    },
    audit: {
      list: (params) => http.get('/audit-logs', { params: clean(params) }),
    },
    health: () => http.get('/health'),
  };
}
