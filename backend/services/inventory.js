import { validAmount, precision } from "../services/units.js";
import { randomUUID } from "node:crypto";
import pg from "pg";

let pool;
export function mode() {
  const m = process.env.KC_INVENTORY_MODE || "mongo";
  if (!["mongo", "setup", "postgres"].includes(m))
    throw new Error("Invalid KC_INVENTORY_MODE");
  return m;
}
export function database() {
  if (mode() === "mongo" || !process.env.DATABASE_URL)
    throw new Error("Inventory database disabled");
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000,
    });
    pool.on("error", () => console.error("Inventory connection interrupted"));
  }
  return pool;
}
export class StockError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function check(condition, message, status) {
  if (!condition) throw new StockError(message, status);
}
function field(value, max) {
  check(
    typeof value === "string" && value.trim().length <= max,
    "Invalid inventory field",
  );
  return value.trim();
}
const units = (n,unit) => validAmount(n,unit) && n <= 999999999;
export function validateMovement(data,unit) {
  const type = data.type;
  check(
    ["opening", "purchase", "return", "sale", "damage", "correction"].includes(
      type,
    ),
    "Unknown stock movement",
  );
  check(
    units(data.quantity,unit) &&
      (type === "opening" || type === "correction" || data.quantity > 0),
    "Enter whole pieces or metres with up to two decimals",
  );
  const reason = field(data.reason, 180);
  check(reason, "Give a reason or receipt number");
  const requestId = field(data.requestId, 64);
  check(/^[a-f0-9-]{36}$/i.test(requestId), "Missing operation ID");
  if (type === "opening") {
    const sku = field(data.sku, 64).toUpperCase();
    check(
      /^[A-Z0-9][A-Z0-9._-]*$/.test(sku),
      "Use letters, numbers, dots, underscores or hyphens in the SKU",
    );
    return {
      type,
      reason,
      requestId,
      quantity: data.quantity,
      sku,
      size: field(data.size ?? "", 40),
      colour: field(data.colour ?? "", 60),
    };
  }
  check(units(data.expected,unit), "Reload inventory before making changes");
  return {
    type,
    reason,
    requestId,
    quantity: data.quantity,
    expected: data.expected,
    id: field(data.id, 80),
  };
}
export function adjustedQuantity(row, op, unit) {
  const before = Number(row.quantity);
  check(
    units(before,unit) && before === op.expected,
    "Stock changed. Reload before saving.",
    409,
  );
  const next =
    op.type === "correction"
      ? op.quantity
      : precision(before + (["sale", "damage"].includes(op.type) ? -1 : 1) * op.quantity);
  check(
    units(next,unit) && next >= Number(row.reserved),
    "Not enough unreserved stock or quantity too large",
    409,
  );
  check(next !== before, "Quantity is unchanged");
  return next;
}
const selectStock = `SELECT r."sourceId",i.id,v.sku,v.size,v.colour,i.quantity::float8 AS quantity,
 i.reserved::float8 AS reserved,(i.quantity-i.reserved)::float8 AS available
 FROM "ProductReference" r JOIN "Inventory" i ON i."productId"=r.id
 JOIN "ProductVariant" v ON v.id=i."variantId" AND v."productId"=r.id
 WHERE r."sourceType"='products' AND r."sourceId"=ANY($1::text[]) ORDER BY v.sku`;

export async function withStock(products, admin = false) {
  const m = mode();
  if (m !== "postgres" || !products.length)
    return admin || m === "setup" ? products.map((p) => ({ ...p, inventoryMode: m })) : products;
  const { rows } = await database().query(selectStock, [
    products.map((p) => String(p._id)),
  ]);
  const byId = new Map();
  for (const row of rows) {
    if (!byId.has(row.sourceId)) byId.set(row.sourceId, []);
    byId
      .get(row.sourceId)
      .push({
        sku: row.sku,
        size: row.size || "",
        colour: row.colour || "",
        stock: Math.max(0, row.available),
      });
  }
  return products.map((p) => {
    const variants = byId.get(String(p._id)) || [];
    const options = (key) => [
      ...new Set(variants.map((v) => v[key]).filter(Boolean)),
    ];
    return {
      ...p,
      inventoryMode: m,
      variants,
      stock: precision(variants.reduce((n, v) => n + v.stock, 0)),
      sizes: options("size"),
      colours: options("colour"),
    };
  });
}
export async function detail(sourceId) {
  const db = database();
  const { rows } = await db.query(selectStock, [[sourceId]]);
  const history = await db.query(
    `SELECT v.sku,m.type,m.quantity,m.reason,m."createdAt"
 FROM "StockMovement" m JOIN "Inventory" i ON i.id=m."inventoryId"
 JOIN "ProductVariant" v ON v.id=i."variantId"
 WHERE i.id=ANY($1::text[]) ORDER BY m."createdAt" DESC LIMIT 15`,
    [rows.map((r) => r.id)],
  );
  return { rows, history: history.rows };
}

export async function openVariant(client, p, op) {
  check(units(op.quantity,p.sellingUnit), "Invalid stock quantity");
  const code = String(p.productCode || p._id).trim();
  const ref = await client.query(
    `INSERT INTO "ProductReference"
 (id,"sourceType","sourceId","productCode",title,"sellingUnit","fulfillmentType","pricingType","sellingPriceInr","updatedAt")
 VALUES ($1,'products',$2,$3,$4,$5,$6,$7,$8,now())
 ON CONFLICT ("sourceType","sourceId") DO UPDATE SET title=EXCLUDED.title,"sellingPriceInr"=EXCLUDED."sellingPriceInr","updatedAt"=now()
 RETURNING id`,
    [
      randomUUID(),
      String(p._id),
      code,
      p.title,
      p.sellingUnit || "piece",
      (p.fulfillmentType || "in-stock").replaceAll("-", "_"),
      (p.pricingType || "fixed").replaceAll("-", "_"),
      p.price,
    ],
  );
  const productId = ref.rows[0].id;
  const variants = await client.query(
    'SELECT size,colour FROM "ProductVariant" WHERE "productId"=$1',
    [productId],
  );
  for (const v of variants.rows) {
    check(
      !!v.size === !!op.size && !!v.colour === !!op.colour,
      "Use the same option fields as the first SKU",
    );
    check(
      (v.size || "").toLowerCase() !== op.size.toLowerCase() ||
        (v.colour || "").toLowerCase() !== op.colour.toLowerCase(),
      "This size and colour already exist",
      409,
    );
  }
  const variantId = randomUUID(),
    id = randomUUID();
  await client.query(
    `INSERT INTO "ProductVariant" (id,"productId",sku,label,size,colour,"updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())`,
    [
      variantId,
      productId,
      op.sku,
      [op.size, op.colour].filter(Boolean).join(" / ") || "Standard",
      op.size || null,
      op.colour || null,
    ],
  );
  await client.query(
    `INSERT INTO "Inventory" (id,"productId","variantId",quantity,"updatedAt") VALUES ($1,$2,$3,$4,now())`,
    [id, productId, variantId, op.quantity],
  );
  return { id, delta: op.quantity };
}

// All mutations (single SKU and bulk) use the same locked balance and ledger path.
async function applyMovement(client, product, op, adminId) {
  let result;
  if (op.type === "opening") result = await openVariant(client, product, op);
  else {
    const { rows } = await client.query(
      `SELECT i.* FROM "Inventory" i JOIN "ProductReference" r ON r.id=i."productId"
    WHERE i.id=$1 AND r."sourceType"='products' AND r."sourceId"=$2 AND i."variantId" IS NOT NULL FOR UPDATE OF i`,
      [op.id, String(product._id)],
    );
    check(rows.length, "Unknown stock row", 404);
    const next = adjustedQuantity(rows[0], op, product.sellingUnit);
    await client.query(
      'UPDATE "Inventory" SET quantity=$1,"updatedAt"=now() WHERE id=$2',
      [next, op.id],
    );
    result = { id: op.id, delta: precision(next - Number(rows[0].quantity)) };
  }
  // Duplicate operation IDs roll back the transaction, including any balance change.
  await client.query(
    `INSERT INTO "StockMovement" (id,"inventoryId",type,quantity,reason,"adminId") VALUES ($1,$2,$3,$4,$5,$6)`,
    [op.requestId, result.id, op.type, result.delta, op.reason, adminId],
  );
  return result;
}

async function transaction(db, work) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505")
      throw new StockError(
        "Duplicate SKU, product code or request. Reload inventory.",
        409,
      );
    throw error;
  } finally {
    client.release();
  }
}

export async function record(product, body, adminId) {
  check(product && !product.isDemo, "Choose a real catalogue product");
  const op = validateMovement(body,product.sellingUnit);
  return transaction(database(), client => applyMovement(client, product, op, adminId));
}

export const BULK_STOCK_LIMIT = 250;

export function validateBulkRequest(body) {
  const { type, reason, items } = body || {};
  check(["purchase","sale","return","damage","correction"].includes(type),
    "Choose an existing SKU movement.");
  const note = field(reason, 180);
  check(note, "Give a reason or receipt number");
  check(Array.isArray(items) && items.length > 0 && items.length <= BULK_STOCK_LIMIT,
    "Select 1 to " + BULK_STOCK_LIMIT + " stock lines.");
  const ids = new Set(), requests = new Set();
  const lines = items.map(item => {
    check(item && typeof item === "object" && !Array.isArray(item), "Invalid stock line");
    const productId = field(item.productId, 128);
    const id = field(item.id, 80);
    const requestId = field(item.requestId, 64);
    check(productId && id && /^[a-f0-9-]{36}$/i.test(requestId), "Invalid stock line identity");
    check(!ids.has(id) && !requests.has(requestId), "Duplicate stock line or operation ID");
    ids.add(id); requests.add(requestId);
    return {productId, id, requestId, type, reason: note, quantity: item.quantity, expected: item.expected};
  });
  return lines;
}

// One transaction for the entire selection: either every stock line and its audit
// entry are saved, or none are. Lock SKU rows in a consistent order.
export async function recordBulk(products, body, adminId, db) {
  const lines = validateBulkRequest(body);
  const byProduct = new Map(products.map(p => [String(p._id), p]));
  const operations = lines.map(line => {
    try {
      const product = byProduct.get(line.productId);
      check(product && !product.isDemo && product.status !== "archived",
        "Catalogue product unavailable.", 404);
      check(line.type !== "sale" || (product.status !== "draft" && product.salesChannels?.showroom !== false),
        "Only published showroom products can be sold.");
      return { product, op: validateMovement(line, product.sellingUnit) };
    } catch (error) {
      if (error instanceof StockError) error.rowId = line.id;
      throw error;
    }
  }).sort((a,b) => a.op.id < b.op.id ? -1 : a.op.id > b.op.id ? 1 : 0);
  return transaction(db || database(), async client => {
    const results = [];
    for (const { product, op } of operations) {
      try {
        results.push(await applyMovement(client, product, op, adminId));
      } catch (error) {
        if (error instanceof StockError) error.rowId = op.id;
        throw error;
      }
    }
    return results;
  });
}
