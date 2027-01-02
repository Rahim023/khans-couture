import { publicApi, API_BASE_URL } from "../services/api";

// Share only public browse snapshots in the current tab. Detail/checkout calls
// bypass this cache. Aborting one page must not cancel another page's read.
const snapshots = new Map();
const pending = new Map();
let revision = 0;
function clear() {
  revision++;
  snapshots.clear();
  pending.clear();
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === "kc-stock-change") clear();
  });
}
async function readAll(collection, sort) {
  const items = [];
  for (let page = 1; page <= 500; page++) {
    const { data } = await publicApi.get("/products", {
      params: { collection: collection === "all" ? undefined : collection, page, limit: 100, sort },
    });
    const rows = Array.isArray(data) ? data : data.products;
    if (!Array.isArray(rows)) throw Error("Invalid catalogue");
    items.push(...rows.filter(row => row?._id));
    if (!rows.length || !(page < data.pagination?.pages)) break;
  }
  return items;
}
export async function catalogue(signal, { collection = "all", sort = "newest", refresh = false } = {}) {
  const key = JSON.stringify([collection, sort]);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const cached = snapshots.get(key);
  if (!refresh && cached?.until > Date.now()) return cached.items;
  if (!pending.has(key)) {
    const started = revision;
    const work = readAll(collection, sort).then(items => {
      if (started === revision) {
        snapshots.set(key, { items, until: Date.now() + 10000 });
        while (snapshots.size > 8) snapshots.delete(snapshots.keys().next().value);
      }
      return items;
    }).finally(() => {
      if (pending.get(key) === work) pending.delete(key);
    });
    pending.set(key, work);
  }
  const items = await pending.get(key);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return items;
}
export function primaryImage(p) {
  const image = Array.isArray(p.images) && p.images.find((i) => i?.isPrimary) || p.images?.[0];
  const url =
    image?.url ||
    (typeof image === "string" ? image : null) ||
    p.img ||
    p.image ||
    "";
  if (typeof url !== "string") return "";
  return url.startsWith("/uploads/")
    ? API_BASE_URL.replace(/\/api$/, "") + url
    : url;
}
