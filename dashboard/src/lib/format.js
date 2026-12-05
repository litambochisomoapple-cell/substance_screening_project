// lib/format.js - display helpers. Times arrive as UTC and show in the viewer's local time.
const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short' });

export const fmtDateTime = (v) => (v ? dateTimeFmt.format(new Date(v)) : '—');
export const fmtTime = (v) => (v ? timeFmt.format(new Date(v)) : '—');
export const fmtDay = (isoDay) => dayFmt.format(new Date(`${isoDay}T00:00:00`));

export const fmtPct = (v, digits = 1) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : `${(Number(v) * 100).toFixed(digits)}%`;

export const fmtNum = (v, digits = 1) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(digits);

export const titleCase = (s) => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—');

export function timeAgo(v) {
  if (!v) return 'never';
  const secs = Math.round((Date.now() - new Date(v).getTime()) / 1000);
  if (secs < 60) return `${Math.max(secs, 0)}s ago`;
  if (secs < 3600) return `${Math.round(secs / 60)} min ago`;
  if (secs < 86400) return `${Math.round(secs / 3600)} h ago`;
  return `${Math.round(secs / 86400)} d ago`;
}

// Fill missing days with zeros so the line chart has a continuous x-axis.
export function fillDays(rows, days = 30) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const r = byDay.get(key);
    out.push({ day: key, total: r?.total ?? 0, suspicious: r?.suspicious ?? 0, normal: r?.normal ?? 0 });
  }
  return out;
}
