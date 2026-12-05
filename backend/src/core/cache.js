// src/core/cache.js - small in-memory TTL cache.
// Used for read-heavy, rarely-changing data (stations, stats, model evaluation).
// Entries are cleared by key prefix when domain events say the data changed.
class MemoryCache {
  constructor() {
    this.store = new Map();
    this.pending = new Map(); // de-duplicates concurrent misses for the same key
  }

  get(key) {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key, value, ttlMs) {
    this.store.set(key, { value, expires: Date.now() + ttlMs });
  }

  // Returns the cached value, or runs loader() once and caches its result.
  async wrap(key, ttlMs, loader) {
    const cached = this.get(key);
    if (cached !== undefined) return cached;
    if (this.pending.has(key)) return this.pending.get(key);

    const p = Promise.resolve()
      .then(loader)
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, p);
    return p;
  }

  invalidate(prefix) {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }
}

module.exports = { MemoryCache };
