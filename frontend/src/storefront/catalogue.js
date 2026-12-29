import { api, API_BASE_URL } from "../services/api";
export async function catalogue(signal) {
  const items = [];
  for (let page = 1; !signal.aborted; page++) {
    const { data } = await api.get("/products", {
      params: { page, limit: 100, sort: "newest" },
      signal,
    });
    const rows = Array.isArray(data) ? data : data.products;
    if (!Array.isArray(rows)) throw Error("Invalid catalogue");
    items.push(...rows.filter(row => row?._id));
    if (!rows.length || !(page < data.pagination?.pages)) break;
  }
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
