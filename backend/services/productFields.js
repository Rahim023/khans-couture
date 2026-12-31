import {
  SUPPORTED_COLLECTIONS,
  SUPPORTED_STATUSES,
} from "../utils/normalizeProduct.js";
export function fields(body, creating = false) {
  const data = {};
  for (const key of [
    "title",
    "category",
    "description",
    "slug",
    "productCode",
    "section",
    "sellingUnit",
    "stitchingType",
    "fulfillmentType",
    "pricingType",
    "status",
  ]) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string") throw Error("Invalid " + key);
      data[key] = body[key].trim();
    }
  }
  if (creating && (!data.title || !data.category || body.price == null))
    throw Error("Title, category and price are required");
  if (data.title === "" || data.category === "")
    throw Error("Title and category cannot be empty");
  if (data.status !== undefined && !SUPPORTED_STATUSES.includes(data.status))
    throw Error("Invalid publication status");
  for (const key of ["price", "stock"]) {
    if (body[key] === undefined) continue;
    const raw = body[key];
    if (
      !["number", "string"].includes(typeof raw) ||
      !(key === "stock" ? (body.sellingUnit === "metre" ? /^\d{1,9}(\.\d{1,2})?$/ : /^\d{1,9}$/) : /^\d{1,10}(\.\d{1,2})?$/).test(
        String(raw).trim(),
      )
    )
      throw Error("Invalid " + key);
    data[key] = Number(raw);
  }
  if (body.collections !== undefined) {
    const list = Array.isArray(body.collections)
      ? body.collections
      : [body.collections];
    if (!list.length || !list.every((c) => SUPPORTED_COLLECTIONS.includes(c)))
      throw Error("Select a valid collection");
    data.collections = [...new Set(list)];
  }
  if (body.trending !== undefined) {
    if (![true, false, "true", "false"].includes(body.trending))
      throw Error("Invalid featured flag");
    data.trending = String(body.trending) === "true";
  }
  return data;
}
