// Read-only. Run in backend after starting the local API.
import "dotenv/config";
import { database, mode } from "../services/inventory.js";

const name = process.argv.slice(2).join(" ").trim() || "KC Inventory Test";
const port = Number(process.env.PORT || 5000);
const base = "http://localhost:" + port + "/api/products";
async function get(path) {
  const res = await fetch(base + path, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw Error("Store API returned HTTP " + res.status);
  return res.json();
}

let db;
try {
  console.log("Checking", base, "· local configuration", mode());
  if (mode() !== "postgres") throw Error("Expected KC_INVENTORY_MODE=postgres in backend/.env.");
  db = database();
  const result = await db.query(`
    SELECT r."sourceId", r.title, v.sku, i.quantity, i.reserved,
           (i.quantity-i.reserved)::float8 AS available
    FROM "ProductReference" r JOIN "ProductVariant" v ON v."productId"=r.id
    JOIN "Inventory" i ON i."variantId"=v.id AND i."productId"=r.id
    WHERE r."sourceType"='products' AND
          (lower(trim(r.title))=lower($1) OR r."sourceId"=$1 OR r.id IN
           (SELECT "productId" FROM "ProductVariant" WHERE upper(sku)=upper($1)))
    ORDER BY v.sku`, [name]);
  const ids = [...new Set(result.rows.map(row => row.sourceId))];
  if (!ids.length) throw Error('No matching inventory. Run node scripts/checkStoreStock.js "YOUR-SKU"');
  for (const id of ids) {
    const rows = result.rows.filter(row => row.sourceId === id);
    console.log(rows[0].title, id);
    console.table(rows.map(({sku,quantity,reserved,available})=>({sku,quantity,reserved,available})));
    const product = await get("/" + encodeURIComponent(id));
    console.log("Running API mode", product.inventoryMode || "unknown", "· storefront stock", product.stock);
    if (product.inventoryMode !== "postgres") {
      throw Error("Restart the backend on this port with KC_INVENTORY_MODE=postgres. Confirm the frontend uses this API.");
    }
    const variants = product.variants || [];
    const available = rows.reduce((n,r)=>n+r.available,0);
    if (product.stock !== available || variants.length !== rows.length ||
        rows.some(row => variants.find(v=>v.sku===row.sku)?.stock !== row.available)) {
      console.table(variants.map(({sku,stock})=>({sku,stock})));
      throw Error("Mismatch. Check the API database target and SKU mapping before editing stock.");
    }
    console.log("PASS · PostgreSQL and local product API agree. Verify the browser uses this same API.");
  }
} catch (err) {
  console.error(err.message === "fetch failed" ? "Start the local backend and check its port." :
    err.message.replace(/(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\/\S+/gi, "[connection]"));
  process.exitCode = 1;
} finally {
  if (db) await db.end();
}
