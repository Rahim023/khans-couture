// Only catalogue metadata and reference prices can be edited in bulk.
// Inventory balances, SKU identities, images and order history never participate.
import { fields } from "./productFields.js";
import { clean } from "./catalogueSettings.js";

const plain = (value) => value && typeof value === "object" && !Array.isArray(value);
const allowed = new Set([
  "price", "cost", "status", "category", "collections", "brand",
  "fabricTop", "fabricBottom", "fabricDupatta", "embroideryEnabled", "embroideryType",
  "techniques", "occasion", "careInstructions", "includedPieces",
  "channel", "lowStockThreshold", "featured"
]);
const has = (obj, key) => Object.hasOwn(obj, key);
function stringValue(value, max = 100) {
  if (typeof value !== "string" || value.trim().length > max) throw Error("Invalid text value.");
  return value.trim();
}
function listValue(value, max = 100) {
  if (!Array.isArray(value) || value.length > 30) throw Error("Enter up to 30 values.");
  return [...new Set(value.map(v => stringValue(v, max)).filter(Boolean))];
}
export function parseBulkProductEdit(body, inventoryMode) {
  if (!plain(body) || !Array.isArray(body.ids) || !body.ids.length || body.ids.length > 100 ||
      body.ids.some(id => typeof id !== "string" || !id.trim() || id.length > 100) ||
      new Set(body.ids).size !== body.ids.length) throw Error("Select 1–100 unique products per request.");
  const { changes } = body;
  if (!plain(changes) || !Object.keys(changes).length || Object.keys(changes).some(k=>!allowed.has(k)))
    throw Error("Choose valid catalogue fields to update.");
  const updates = fields(Object.fromEntries(["price","status","category","collections"]
    .filter(k=>has(changes,k)).map(k=>[k,changes[k]])));
  if (updates.status === "archived") throw Error("Archive products individually to retain their history.");
  if (has(changes,"category")) updates.category = clean("category", changes.category);
  if (has(changes,"brand")) updates.brand = stringValue(changes.brand);
  for (const [key,path] of [["fabricTop","top"],["fabricBottom","bottom"],["fabricDupatta","dupatta"]])
    if (has(changes,key)) updates["fabric."+path] = clean("fabric",changes[key]);
  if (has(changes,"embroideryEnabled")) {
    if (typeof changes.embroideryEnabled !== "boolean") throw Error("Choose whether embroidery is enabled.");
    updates["embroidery.enabled"] = changes.embroideryEnabled;
    if (!changes.embroideryEnabled) {
      if (has(changes,"embroideryType") && changes.embroideryType || has(changes,"techniques") && changes.techniques?.length)
        throw Error("Remove embroidery details or enable embroidery.");
      updates["embroidery.type"] = "";
      updates["embroidery.techniques"] = [];
    }
  }
  if (has(changes,"embroideryType")) {
    updates["embroidery.type"] = clean("embroidery",changes.embroideryType);
    if (updates["embroidery.type"]) updates["embroidery.enabled"] = true;
  }
  if (has(changes,"techniques")) {
    updates["embroidery.techniques"] = listValue(changes.techniques).map(v=>clean("technique",v));
    if (updates["embroidery.techniques"].length) updates["embroidery.enabled"] = true;
  }
  for (const key of ["occasion","includedPieces","careInstructions"])
    if (has(changes,key)) updates[key] = listValue(changes[key],key==="careInstructions"?250:100);
  if (has(changes,"channel")) {
    if (!["both","online","showroom"].includes(changes.channel)) throw Error("Select a valid sales channel.");
    updates["salesChannels.online"] = changes.channel !== "showroom";
    updates["salesChannels.showroom"] = changes.channel !== "online";
  }
  if (has(changes,"lowStockThreshold")) {
    const n = changes.lowStockThreshold;
    if (n !== null && (typeof n !== "number" || !Number.isInteger(n) || n<0 || n>99999))
      throw Error("Enter a whole-number stock threshold from 0 to 99999, or choose the collection default.");
    updates.lowStockThreshold = n;
  }
  if (has(changes,"featured")) {
    if (typeof changes.featured !== "boolean") throw Error("Invalid featured setting.");
    updates.trending = changes.featured;
    updates["merchandising.isFeatured"] = changes.featured;
  }
  let cost;
  if (has(changes,"cost")) {
    if (inventoryMode === "mongo") throw Error("Cost requires PostgreSQL inventory setup.");
    if (!["number","string"].includes(typeof changes.cost) || !/^\d{1,10}(\.\d{1,2})?$/.test(String(changes.cost)) || Number(changes.cost)<=0)
      throw Error("Enter a positive cost with at most two decimal places.");
    cost = Number(changes.cost);
  }
  return {ids:body.ids,updates,cost};
}
export function validateBulkProduct(product, {updates,cost}) {
  if (!product) throw Error("Product not found.");
  if (product.isDemo) throw Error("Demo products are read-only.");
  if (product.status === "archived") throw Error("Restore the product before editing it.");
  if (product.sellingUnit === "metre" && updates.collections && !updates.collections.includes("unstitched"))
    throw Error("Keep metre stock in the unstitched collection.");
  if (("price" in updates || "status" in updates) &&
      (updates.status ?? product.status ?? "published") === "published" &&
      !(Number(updates.price ?? product.price)>0))
    throw Error("Set a positive selling price before publishing.");
  return {updates,cost};
}
