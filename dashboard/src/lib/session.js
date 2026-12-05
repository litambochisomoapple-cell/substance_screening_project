// lib/session.js - tiny observable store for the signed-in session.
// Plain JS (no React) so the HTTP client, the socket and React can all share it.
const KEY = 'dec-screening-session';

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    // Drop tokens that already expired (the JWT "exp" claim is in seconds).
    const payload = JSON.parse(atob(s.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

let current = read();
const listeners = new Set();

export const session = {
  get: () => current,
  getToken: () => current?.token ?? null,
  set(next) {
    current = next;
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch { /* storage blocked: session lives in memory only */ }
    listeners.forEach((l) => l());
  },
  clear() { session.set(null); },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
