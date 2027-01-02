// Bounded, process-local snapshots for public reads only. Never use this for
// authentication, checkout, invoice/payment or authoritative stock validation.
export function createReadCache({ ttlMs = 3000, maxEntries = 64, maxPending = 12, now = Date.now } = {}) {
  const entries = new Map();
  const pending = new Map();
  let active = 0;
  let generation = 0;

  function get(key, load) {
    const cached = entries.get(key);
    if (cached && cached.expires > now()) {
      entries.delete(key);
      entries.set(key, cached);
      return Promise.resolve(cached.value);
    }
    entries.delete(key);
    if (pending.has(key)) return pending.get(key);
    if (active >= maxPending) {
      return Promise.reject(Object.assign(new Error("Public reads busy"), { status: 503 }));
    }
    const revision = generation;
    active++;
    const work = Promise.resolve().then(load).then(value => {
      if (generation === revision && ttlMs > 0) {
        entries.set(key, { value, expires: now() + ttlMs });
        while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
      }
      return value;
    }).finally(() => {
      active--;
      if (pending.get(key) === work) pending.delete(key);
    });
    pending.set(key, work);
    return work;
  }

  function clear() {
    generation++;
    entries.clear();
    // Existing callers complete, but cannot refill cache following an edit.
    pending.clear();
  }

  return { get, clear };
}

export const catalogueCache = createReadCache();
export const detailReads = createReadCache({ ttlMs: 0, maxPending: 12 });
export const searchCache = createReadCache({ ttlMs: 3000, maxEntries: 64, maxPending: 6 });
export const settingsCache = createReadCache({ ttlMs: 15000, maxEntries: 8, maxPending: 4 });
export function invalidatePublicReads() {
  catalogueCache.clear();
  searchCache.clear();
  detailReads.clear();
  settingsCache.clear();
}
