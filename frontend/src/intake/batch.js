import { api } from "../services/api.js";
export const uid = () => crypto.randomUUID();
export const labels = {
  unstitched: "Unstitched",
  bridals: "Bridal",
  "ready-to-wear": "Ready to Wear",
  "luxury-pret": "Luxury Prêt",
};
export const blank = () => ({
  id: uid(),
  title: "",
  category: "",
  online: true,
  showroom: true,
  hasEmbroidery: false,
  collections: ["unstitched"],
  stock: "1",
  price: "",
  cost: "",
  colour: "",
  size: "",
  fabric: "",
  embroidery: "",
  description: "",
  photos: [],
  selected: true,
});
export function group(files, method, count, sort) {
  let list = [...files];
  if (sort !== "selected")
    list.sort((a, b) =>
      sort === "date"
        ? a.file.lastModified - b.file.lastModified
        : a.file.name.localeCompare(b.file.name, undefined, { numeric: true }),
    );
  const groups = new Map();
  list.forEach((photo, i) => {
    const key =
      method === "folders"
        ? photo.file.webkitRelativePath.split("/").slice(0, -1).join("/")
        : method === "manual"
          ? i
          : Math.floor(i / count);
    if (!groups.has(key))
      groups.set(key, {
        ...blank(),
        title: method === "folders" ? key.split("/").pop() : "",
        photos: [],
      });
    groups.get(key).photos.push(photo);
  });
  return [...groups.values()];
}
export function move(rows, from, index, to, pos) {
  const next = rows.map((r) => ({ ...r, photos: [...r.photos] }));
  const [pic] = next[from].photos.splice(index, 1);
  next[to].photos.splice(pos ?? next[to].photos.length, 0, pic);
  return next.filter((r) => r.photos.length);
}
export const measured = r => r.collections?.includes("unstitched") && ["fabric","dupatta"].includes(r.unstitchedType);
export const options = (r) =>
  (r.variants || [r]).map((v) => ({
    size: measured(r) ? "" : v.size.trim(),
    colour: v.colour.trim(),
    quantity: v.stock === "" ? null : Number(v.stock),
  }));
export function issue(r) {
  if (!r.title.trim() || !r.collections.length)
    return "Add a name and collection.";
  if (!r.photos.length || r.photos.length > 40) return "Choose 1–40 photos.";
  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(r.price) ||
    Number(r.price) <= 0 ||
    (r.cost !== "" && !/^\d{1,10}(\.\d{1,2})?$/.test(r.cost))
  )
    return "Check selling and cost prices.";
  const vs = options(r);
  if (vs.some((v) => v.quantity > 0) && !(Number(r.cost) > 0))
    return "Enter cost for stocked products.";
  if (r.online === false && r.showroom === false)
    return "Choose at least one sales channel.";
  if (
    r.threshold != null &&
    (!Number.isInteger(+r.threshold) ||
      +r.threshold < 0 ||
      +r.threshold > 99999)
  )
    return "Check the stock alert threshold.";
  if (
    new Set(
      r.photos.map((p) =>
        [p.file.name, p.file.size, p.file.lastModified].join("/"),
      ),
    ).size !== r.photos.length
  )
    return "Same photo selected twice. Check this group.";
  if (
    vs.some((v) => !Number.isFinite(v.quantity) || (measured(r) ? !/^\d+(\.\d{1,2})?$/.test(String(v.quantity)) : !Number.isInteger(v.quantity)) || v.quantity < 0) ||
    vs.reduce((a, v) => a + v.quantity, 0) > 999999999
  )
    return "Check opening stock.";
  if (
    vs.some(
      (v) =>
        !!v.size !== !!vs[0].size ||
        !!v.colour !== !!vs[0].colour ||
        v.size.length > 40 ||
        v.colour.length > 60,
    ) ||
    new Set(vs.map((v) => JSON.stringify([v.size, v.colour]).toLowerCase()))
      .size !== vs.length
  )
    return "Enter distinct variants with consistent size and colour fields.";
  if (r.fabric.length > 100 || r.embroidery.length > 100)
    return "Fabric and embroidery must be 100 characters or less.";
  return "";
}
export function photos(files) {
  return Array.from(files, (f) => {
    if (
      !/^(image\/(jpeg|png|webp))$/.test(f.type) ||
      f.size > 10485760 ||
      !f.size
    )
      throw Error(f.name + " — choose a JPG, PNG or WebP up to 10 MB.");
    return { id: uid(), file: f };
  });
}
export async function send(row, status, progress) {
  const hashes = [];
  for (const photo of row.photos) {
    if (!photo.hash) {
      const form = new FormData();
      form.append("image", photo.file);
      const { data } = await api.post("/admin/intake/photo", form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 90000,
      });
      photo.hash = data.hash;
      progress();
    }
    hashes.push(photo.hash);
  }
  const {
    title,
    category,
    price,
    cost,
    collections,
    id,
    description,
    fabric,
    embroidery,
  } = row;
  const { data } = await api.post(
    "/admin/intake",
    {
      id,
      title,
      category,
      price,
      cost,
      collections,
      description,
      fabric,
      embroidery,
      status,
      photos: hashes,
      online: row.online,
      showroom: row.showroom,
      threshold: row.threshold,
      bottom: row.bottom,
      dupatta: row.dupatta,
      hasEmbroidery: row.hasEmbroidery,
      techniques: row.techniques,
      variants: options(row),
      unstitchedType: row.collections.includes("unstitched") ? row.unstitchedType || "suit" : undefined,
    },
    { timeout: 60000 },
  );
  return data;
}
export function draft(key, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("kc-product-upload", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("batches");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result,
        tx = db.transaction(
          "batches",
          value === undefined ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("batches");
      const op =
        value === undefined
          ? table.get(key)
          : value === null
            ? table.delete(key)
            : table.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(op.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
