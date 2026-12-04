// Persist before sending: a lost response or page reload must not make retry safe.
export function createPaymentMutationLocks(storage) {
  const running = new Set();
  const key = (id) => `hermes:payment-mutation:${id}`;
  const locked = (id) => {
    if (!id) return false;
    try { return running.has(id) || storage.getItem(key(id)) !== null; }
    catch { return true; } // If persistence is unavailable, do not send mutations.
  };
  return {
    locked,
    begin(id) {
      if (!id || locked(id)) return false;
      try {
        storage.setItem(key(id), 'unresolved');
        if (storage.getItem(key(id)) !== 'unresolved') return false;
        running.add(id);
        return true;
      } catch { return false; }
    },
    finish(id, acknowledged) {
      running.delete(id);
      if (acknowledged) {
        try { storage.removeItem(key(id)); } catch { /* remain locked */ }
      }
    },
    resolve(id) {
      if (running.has(id)) return false;
      try { storage.removeItem(key(id)); return storage.getItem(key(id)) === null; }
      catch { return false; }
    },
  };
}
