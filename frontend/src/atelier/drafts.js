// Explicit, device-only saves. IndexedDB keeps reference files alongside the form.
export async function draft(key, action = "get", value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("kc-atelier-v2", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "drafts",
        action === "get" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts"),
        req = action === "put" ? store.put(value, key) : store[action](key);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
