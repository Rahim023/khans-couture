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
        action === "get" || action === "getAllKeys" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts"),
        req =
          action === "put"
            ? store.put(value, key)
            : action === "getAllKeys"
              ? store.getAllKeys()
              : store[action](key);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// Scope local files to this browser profile and account. Guest saves keep their original key.
export function owner() {
  if (!localStorage.getItem("token")) return "guest";
  const user = JSON.parse(localStorage.getItem("user") || "null");
  return user?._id || user?.id || "unavailable";
}
export const prefix = () => "history:" + owner() + ":";
export const designKey = (bridal, piece) =>
  (bridal ? "bridal" : "custom") + "-" + (piece || "new");
export async function versions() {
  const scope = prefix();
  const keys = await draft(null, "getAllKeys");
  return keys
    .filter((k) => typeof k === "string" && k.startsWith(scope))
    .map((k) => ({ ...JSON.parse(k.slice(scope.length)), key: k }))
    .sort((a, b) => b.at - a.at);
}
export async function snapshot(design, data) {
  if (owner() === "unavailable") throw Error("Sign in again");
  const info = {
    design,
    step: data.step,
    title: data.values.Garment || "",
    at: Date.now(),
    files: data.images.length + data.samples.length,
    id: crypto.randomUUID(),
  };
  const key = prefix() + JSON.stringify(info);
  await draft(key, "put", data);
  return { ...data, storageKey: key };
}
export async function latest(design, id) {
  const row = (await versions()).find(
    (x) => x.design === design && (!id || x.id === id),
  );
  if (!row) return !id && owner() === "guest" ? draft(design) : null;
  const data = await draft(row.key);
  return data ? { ...data, storageKey: row.key } : null;
}
