import { extended, precision } from "./units.js";
import { movements } from "./businessReport.js";
import { SaleError } from "./pos.js";

// Read old receipts against their original sale. A linked profile can have
// a newer customer code, which must also be searchable.
export const buyerCode = `coalesce(i.snapshot->'buyer'->>'customerId',c."customerId",
  CASE WHEN s."customerId" IS NULL AND i.snapshot->'buyer'->>'name'='Walk-in customer' THEN 'KC-WLK' END)`;

function day(value) {
  if (!value) return null;
  if (
    typeof value !== "string" ||
    !/^20\d\d-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new SaleError("Choose a valid invoice date.");
  return value;
}

export function saleMetrics(d, costs) {
  // Use the same pre-tax discount and return allocation as Business.
  // Unpriced exchange lines only cancel against their own returns.
  const groups = new Map();
  for (const line of movements(d, costs)) {
    const g = groups.get(line.sourceLine) || {
      net: 0,
      qty: 0,
      cost: line.cost,
    };
    g.net += line.net;
    g.qty = precision(g.qty + line.qty);
    groups.set(line.sourceLine, g);
  }
  let profit = 0,
    quantity = 0,
    unknown = false;
  for (const g of groups.values()) {
    quantity = precision(quantity + g.qty);
    if (g.cost === null && (g.qty || g.net)) unknown = true;
    else profit += g.net - extended(g.cost || 0, g.qty);
  }
  return { quantity, profit: unknown ? null : profit };
}

export function registerRow(row) {
  const d = row.snapshot,
    cancelled = row.status === "cancelled";
  const items = d.lines.map((l) => ({
    productId: row.products?.[l.sku] || null,
    name: l.name,
    sku: l.sku,
    qty: l.qty,
  }));
  for (const a of d.activity || []) {
    if (a.replacement)
      items.push({
        productId: a.replacement.productId || null,
        name: a.replacement.name,
        sku: a.replacement.sku,
        qty: a.replacement.qty,
        replacement: true,
      });
  }
  let metrics = { quantity: null, profit: null };
  try {
    metrics = saleMetrics(d, row.costs || {});
  } catch {
    /* Keep imperfect historical invoices searchable. */
  }
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    date: d.date,
    customerId: row.customerId,
    currentCode: row.currentCode || row.customerId,
    name: d.buyer?.name,
    phone: d.buyer?.phone || "",
    type: row.kind,
    items,
    methods: Object.keys(d.payments || {}).filter((k) => d.payments[k] > 0),
    total: d.total,
    paid: d.paid,
    due: d.due,
    refunded: d.refunded || 0,
    payment: row.payment,
    exchange: row.exchanged,
    hasReturn: row.has_return,
    ...metrics,
    ...(cancelled ? { profit: null, quantity: 0 } : {}),
  };
}

export async function salesRegister(db, query) {
  const from = day(query.from),
    to = day(query.to);
  if (from && to && from > to)
    throw new SaleError("Start date must be on or before end date.");
  const offset = Number(query.offset || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
    throw new SaleError("Invalid page.");
  const term = String(query.q || "")
    .trim()
    .slice(0, 100);
  const args = [];
  const bind = (v) => {
    args.push(v);
    return "$" + args.length;
  };
  const where = [];
  if (from)
    where.push(
      `s."createdAt" >= ${bind(from)}::date - interval '5 hours 30 minutes'`,
    );
  if (to)
    where.push(
      `s."createdAt" < ${bind(to)}::date + interval '18 hours 30 minutes'`,
    );
  if (term) {
    const q = bind(term);
    const phone = /^[+0-9(). -]+$/.test(term) ? term.replace(/\D/g, "") : "";
    const match = [
      `strpos(lower(concat_ws(' ',s.id,s."invoiceNumber",${buyerCode},c."customerId",i.snapshot->'buyer'->>'name',i.snapshot->'buyer'->>'phone')),lower(${q}))>0`,
      `EXISTS(SELECT 1 FROM "SaleItem" l JOIN "ProductReference" p ON p.id=l."productId" WHERE l."saleId"=s.id AND strpos(lower(concat_ws(' ',l."titleSnapshot",l."skuSnapshot",p."sourceId",p."productCode")),lower(${q}))>0)`,
      `EXISTS(SELECT 1 FROM jsonb_array_elements(i.snapshot->'activity') e WHERE strpos(lower(concat_ws(' ',e->'replacement'->>'sku',e->'replacement'->>'name',e->'replacement'->>'productId')),lower(${q}))>0)`,
    ];
    if (phone)
      match.push(
        `strpos(regexp_replace(i.snapshot->'buyer'->>'phone','[^0-9]','','g'),${bind(phone)})>0`,
      );
    where.push("(" + match.join(" OR ") + ")");
  }
  const filters = [];
  const options = {
    payment: {
      due: "due>0 AND status<>'cancelled'",
      paid: "payment='paid'",
      partial: "payment='partial'",
      unpaid: "payment='unpaid'",
    },
    state: {
      confirmed: "status='confirmed'",
      returns: "status IN ('returned','partially_returned')",
      returned: "status='returned'",
      partial: "status='partially_returned' AND has_return",
      exchanged: "exchanged",
      refunded: "refund>0",
      cancelled: "status='cancelled'",
    },
    kind: { walk: "kind='Walk-in'", registered: "kind='Registered'" },
    method: {
      Cash: "snapshot->'payments' ? 'Cash'",
      Card: "snapshot->'payments' ? 'Card'",
      UPI: "snapshot->'payments' ? 'UPI'",
      split: "(SELECT count(*) FROM jsonb_object_keys(snapshot->'payments'))>1",
    },
  };
  for (const [key, map] of Object.entries(options)) {
    const v = query[key];
    if (!v) continue;
    if (typeof v !== "string" || !Object.hasOwn(map, v))
      throw new SaleError("Invalid sales filter.");
    filters.push(map[v]);
  }
  if (query.outstanding === "true") filters.push(options.payment.due);
  const { rows } = await db.query(
    `
 WITH base AS (
 SELECT s.id,s."invoiceNumber" AS number,s.status,s."createdAt",i.snapshot,
 ${buyerCode} AS "customerId",c."customerId" AS "currentCode",
 CASE WHEN ${buyerCode}='KC-WLK' THEN 'Walk-in' ELSE 'Registered' END AS kind,
 (i.snapshot->>'total')::bigint AS total,(i.snapshot->>'paid')::bigint AS paid,
 (i.snapshot->>'due')::bigint AS due,coalesce((i.snapshot->>'refunded')::bigint,0) AS refund,
 EXISTS(SELECT 1 FROM jsonb_array_elements(i.snapshot->'activity') a WHERE a->>'type'='return') AS has_return,
 EXISTS(SELECT 1 FROM jsonb_array_elements(i.snapshot->'activity') a WHERE a->>'type'='exchange') AS exchanged
 FROM "Sale" s JOIN "Invoice" i ON i."saleId"=s.id LEFT JOIN "Customer" c ON c.id=s."customerId"
 WHERE jsonb_typeof(i.snapshot->'lines')='array' ${where.length ? " AND " + where.join(" AND ") : ""}
 ), classified AS (
 SELECT *, CASE WHEN status='cancelled' THEN 'cancelled' WHEN total=0 THEN 'closed'
 WHEN due=0 THEN 'paid' WHEN paid>0 THEN 'partial' ELSE 'unpaid' END AS payment FROM base
 ), matched AS (SELECT * FROM classified ${filters.length ? "WHERE " + filters.join(" AND ") : ""}),
 totals AS (SELECT count(*)::int AS count,
 coalesce(sum(total) FILTER(WHERE status<>'cancelled'),0) AS billed,
 coalesce(sum(paid) FILTER(WHERE status<>'cancelled'),0) AS received,
 coalesce(sum(due) FILTER(WHERE status<>'cancelled'),0) AS outstanding,
 coalesce(sum(refund) FILTER(WHERE status<>'cancelled'),0) AS refunds FROM matched),
 page AS (SELECT * FROM matched ORDER BY "createdAt" DESC,id DESC LIMIT 20 OFFSET ${bind(offset)})
 SELECT page.*,totals.*,detail.* FROM totals LEFT JOIN page ON true
 LEFT JOIN LATERAL (
 SELECT jsonb_object_agg(l."skuSnapshot",round(l."costSnapshotInr"*100)) AS costs,
 jsonb_object_agg(l."skuSnapshot",p."sourceId") AS products
 FROM "SaleItem" l JOIN "ProductReference" p ON p.id=l."productId"
 WHERE l."saleId"=page.id AND l."skuSnapshot" IS NOT NULL
 ) detail ON true ORDER BY page."createdAt" DESC,page.id DESC`,
    args,
  );
  const { count, billed, received, outstanding, refunds } = rows[0];
  return {
    sales: rows.filter((r) => r.id).map(registerRow),
    more: count > offset + 20,
    summary: {
      count,
      billed: Number(billed),
      received: Number(received),
      outstanding: Number(outstanding),
      refunds: Number(refunds),
    },
  };
}
