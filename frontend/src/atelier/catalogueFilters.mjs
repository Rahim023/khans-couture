export const list = (v) => [v].flat().filter((t) => typeof t === "string" && t.trim());
export const colours = (p) => list(p.colours || p.colors);
export const available = (p) => p.inventoryMode==="postgres" ? !!p.variants?.some(v=>Number(v.stock)>0) : Number(p.stock)>0;
export const fields = {
  "Garment type": (p) => list(p.category==="Garment"?"":p.category),
  Fabric: (p) =>
    list(
      typeof p.fabric === "string"
        ? p.fabric
        : [p.fabric?.top, p.fabric?.bottom, p.fabric?.dupatta],
    ),
  Colour: colours,
  Embroidery: (p) =>
    list([p.embroidery?.type, ...list(p.embroidery?.techniques)]),
  Occasion: (p) => list(p.occasion),
  Size: (p) => list(p.sizes),
  Availability: (p) => [available(p) ? "In stock" : "Made on demand"],
  "Made to order": (p) => [p.madeToOrder?.available ? "Yes" : "No"],
};
export const sorts = {
  Featured: (p) => -Number(p.merchandising?.isFeatured || p.trending || 0),
  "Newest first": (p) => -(Date.parse(p.createdAt) || 0),
  "Price low to high": (p) => Number(p.price) || Infinity,
  "Price high to low": (p) => -Number(p.price) || Infinity,
  "Most popular": (p) =>
    -Number(p.merchandising?.isBestseller || p.trending || 0),
};
export function matches(p, q, convert) {
  const term = (q.get("q") || "").toLowerCase().trim();
  if (
    term &&
    ![
      p.title,
      p.name,
      p.productCode,
      ...Object.values(fields).flatMap((f) => f(p)),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term)
  )
    return false;
  const price = Number(convert(p.price));
  if (
    (q.get("min") && price < Number(q.get("min"))) ||
    (q.get("max") && price > Number(q.get("max")))
  )
    return false;
  return Object.entries(fields).every(
    ([name, values]) =>
      !q.has(name) || q.getAll(name).some((v) => values(p).includes(name === "Availability" && v === "Out of stock" ? "Made on demand" : v)),
  );
}
export const filterKeys = new Set([...Object.keys(fields), "min", "max"]);
export const filterLabel = (k,v) => k==="min"?"Minimum · "+v:k==="max"?"Maximum · "+v:k==="Availability"&&v==="Out of stock"?"Made on demand":k==="q"?"Search · "+v:k+" · "+v;
export function resetFilters(q, includeSearch=false) {
  const next=new URLSearchParams(q);
  for(const k of filterKeys) next.delete(k);
  if(includeSearch) next.delete("q");
  next.delete("page");
  return next;
}
