// lib/queryKeys.js - every cache key in one place, so invalidation can never miss a typo.
export const qk = {
  stats: ['stats'],
  stations: ['stations'],
  inspections: {
    all: ['inspections'],
    list: (params) => ['inspections', 'list', params],
    map: ['inspections', 'map'],
    detail: (id) => ['inspections', 'detail', Number(id)],
  },
  verify: (id) => ['evidence', 'verify', Number(id)],
  alerts: {
    all: ['alerts'],
    list: (params) => ['alerts', 'list', params],
  },
  devices: ['devices'],
  users: ['users'],
  models: {
    all: ['models'],
    evaluation: ['models', 'evaluation'],
    training: ['models', 'training'],
  },
  audit: (params) => ['audit', params],
  live: (deviceUid) => ['live', deviceUid],
  health: ['health'],
};
