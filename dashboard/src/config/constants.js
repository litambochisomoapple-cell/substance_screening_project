// config/constants.js - domain vocabulary and how each value looks.
// Adding a new status means adding one line here; no component changes (Open/Closed).
export const ROLES = ['admin', 'supervisor', 'officer', 'analyst'];
export const STAFF = ['admin', 'supervisor', 'officer'];
export const MANAGERS = ['admin', 'supervisor'];
export const ANALYSTS = ['admin', 'supervisor', 'analyst'];

export const CATEGORIES = ['cosmetic', 'food', 'beverage', 'pharmaceutical', 'other'];
export const EVIDENCE_ACTIONS = ['sample_collected', 'sent_to_lab', 'released', 'closed'];
export const LAB_OUTCOMES = ['positive', 'negative', 'inconclusive'];

// tone -> Tailwind classes (used by <Badge tone="..."/>)
export const TONES = {
  green: 'bg-green-100 text-green-800 ring-green-600/20',
  red: 'bg-red-100 text-red-800 ring-red-600/20',
  amber: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  blue: 'bg-blue-100 text-blue-800 ring-blue-600/20',
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  purple: 'bg-purple-100 text-purple-800 ring-purple-600/20',
};

export const STATUS_TONE = {
  // verdicts
  normal: 'green', suspicious: 'red', pending: 'amber',
  // inspection status
  in_progress: 'amber', completed: 'blue', cancelled: 'slate',
  // alert status
  new: 'red', acknowledged: 'blue', escalated: 'purple', closed: 'slate',
  // severity
  high: 'red', medium: 'amber', low: 'blue',
  // lab outcome
  positive: 'red', negative: 'green', inconclusive: 'amber',
  // device status
  online: 'green', offline: 'slate', maintenance: 'amber',
  // roles
  admin: 'purple', supervisor: 'blue', officer: 'green', analyst: 'amber',
};

export const CHART_COLORS = {
  normal: '#16a34a',
  suspicious: '#dc2626',
  total: '#2563eb',
  categories: ['#2563eb', '#0891b2', '#d97706', '#7c3aed', '#64748b'],
  sensors: { mq2_value: '#2563eb', mq135_value: '#d97706', mq138_value: '#7c3aed' },
};

export const SENSORS = [
  { key: 'mq2_value', label: 'MQ-2', unit: 'ppm', hint: 'smoke / combustible gas', max: 600 },
  { key: 'mq135_value', label: 'MQ-135', unit: 'ppm', hint: 'air quality / VOCs', max: 450 },
  { key: 'mq138_value', label: 'MQ-138', unit: 'ppm', hint: 'organic solvents', max: 300 },
  { key: 'temperature_c', label: 'Temperature', unit: '°C', hint: 'ambient', max: 50 },
  { key: 'humidity_pct', label: 'Humidity', unit: '%', hint: 'ambient', max: 100 },
];
