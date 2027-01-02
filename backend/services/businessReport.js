import { precision,extended } from "../services/units.js";
import {costLookup} from "./orderCosts.js";
import Product from "../models/Products.js";
import Order from "../models/orders.js";
import { previewItem } from "./demoCatalogue.js";
import { database, mode } from "./inventory.js";
import { share } from "./invoiceActions.js";
import { invoiceRegister, invoiceSummary } from "./invoiceLedger.js";

const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const ist = (d) => iso(new Date(d).getTime() + 19800000);
export const clock = d => isoTime(d).slice(11,19);
const isoTime = d => new Date(new Date(d).getTime()+19800000).toISOString();
const valid = (d) =>
  typeof d === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  iso(d) === d;
const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
const names = {
  bridals: "Bridal",
  "luxury-pret": "Luxury Prêt",
  unstitched: "Unstitched",
  "ready-to-wear": "Ready to wear",
};
export function period(query, now = new Date()) {
  const today = ist(now);
  const { preset = "week" } = query;
  const end = preset === "custom" ? query.end : today;
  const start =
    preset === "today"
      ? today
      : preset === "month"
        ? today.slice(0, 8) + "01"
        : preset === "ten"
          ? iso(Date.parse(today) - 9 * DAY)
        : preset === "week"
          ? iso(Date.parse(today) - 6 * DAY)
          : preset === "custom"
            ? query.start
            : null;
  if (
    !valid(start) ||
    !valid(end) ||
    end > today ||
    start > end ||
    Date.parse(end) - Date.parse(start) > 365 * DAY
  )
    return null;
  return { today, start, end };
}

// Amounts stay in paise. Allocate the bill discount before tax using the
// same cumulative rounding convention as the POS returns service.
export function movements(d, costs) {
  const events = [],
    items = new Map(),
    weight = sum(d.lines, "net") + d.stitching + d.extra;
  let offset = 0;
  function push(key, l, at, net, cost) {
    const item = {
      sourceLine: key,
      sku: l.sku,
      name: l.name,
      qty: l.qty,
      net,
      cost: cost > 0 ? cost : null,
    };
    items.set(key, { ...item, used: 0 });
    events.push({ ...item, day:ist(at),time:clock(at) });
  }
  d.lines.forEach((l, i) => {
    const net =
      l.net -
      (share(d.billDiscount, offset + l.net, weight) -
        share(d.billDiscount, offset, weight));
    offset += l.net;
    push("item:" + i, l, d.date, net, costs[l.sku]);
  });
  for (const a of d.activity || []) {
    if (a.type === "payment") continue;
    const item = items.get(a.line);
    if (!item || precision(item.used + a.qty) > item.qty) throw Error("Unmatched return");
    const day = ist(a.date),
      credit =
        share(item.net, item.used + a.qty, item.qty) -
        share(item.net, item.used, item.qty);
    item.used = precision(item.used + a.qty);
    events.push({
      sourceLine: item.sourceLine,
      sku: item.sku,
      name: item.name,
      time: clock(a.date),
      qty: -a.qty,
      net: -credit,
      cost: item.cost,
      day,
    });
    // Old exchange receipts contain the selling price only. Never substitute today's cost.
    if (a.replacement)
      push(
        a.key,
        a.replacement,
        a.date,
        extended(a.replacement.unit,a.replacement.qty),
        a.costSnapshotPaise,
      );
  }
  return events;
}

export function summarize(
  range,
  { stocks, sales, payments, jobs, products, web },
) {
  const { today, start, end } = range,
    within = (d) => d >= start && d <= end;
  const index = new Map(products.map((p) => [p._id, p])),
    bySku = new Map();
  const stock = [],
    balances = [],
    lines = [],
    receipts = [],
    recent = [],
    tasks = [],
    deposits = [],
    warnings = new Set();
  let value = 0,
    unknown = 0;
  for (const r of stocks) {
    const p = index.get(r.sourceId);
    if (p?.isDemo || previewItem(r.sourceId)) continue;
    const image =
      p?.images?.find((i) => i.isPrimary)?.url || p?.images?.[0]?.url || p?.img;
    const info = {
      product: r.sourceId,
      collection: names[p?.collections?.[0]] || "Other",
      image:
        typeof image === "string" && /^(https:\/\/|\/[^/])/.test(image)
          ? image
          : "",
    };
    bySku.set(r.sku, info);
    if (r.quantity === null) continue;
    const available = Number(r.available),
      qty = Number(r.quantity),
      cost = Number(r.cost);
    if (qty > 0 && !(cost > 0)) unknown++;
    else if (qty > 0) value += Math.round(cost * qty * 100);
    if (p?.status !== "archived" && p?.status !== "draft")
      stock.push({
        sku: r.sku,
        name: r.title,
        online:p?.salesChannels?.online!==false,showroom:p?.salesChannels?.showroom!==false,
        product: r.sourceId,
        qty,
        available,
        flag:
          available <= 0
            ? "Sold out"
            : available <= Number(r.threshold)
              ? "Low stock"
              : "",
      });
  }
  const customers = { walk: 0, registered: web.length };
  const bookings = { regular: [], bridal: [] };
  const unresolved = new Set();
  for (const row of sales) {
    const d = row.snapshot;
    if (!d?.lines || !d.date) {
      warnings.add("An invoice without a usable snapshot was excluded.");
      continue;
    }
    const ref = {
      id: row.id,
      number: d.number,
      buyer: d.buyer?.name || "Walk-in",
    };
    if (d.due > 0) balances.push({ ...ref, due: d.due, kind: "POS" });
    if (within(ist(d.date)) && row.status !== "returned") {
      const code = row.customerCode || d.buyer?.customerId;
      const walk = code === "KC-WLK" || (!code && (!d.buyer || d.buyer.name === "Walk-in customer"));
      customers[walk ? "walk" : "registered"]++;
    }
    if (within(ist(d.date)))
      recent.push({ ...ref, day: ist(d.date), total: d.total, due: d.due });
    // Match only returns against their own original invoice line in this period.
    const unknownLines = new Map();
    // A missing original POS cost can be estimated only via the sale's linked
    // product and variant. Never attach it to an unrelated exchange line.
    let events;
    try { events=movements(d,row.costs||{}); }
    catch { unresolved.add(d.number||String(row.id)); warnings.add("An invoice has unmatched merchandise return data; its profit cannot be calculated."); continue; }
    for (const l of events) {
      const estimate = row.catalogueCosts?.[l.sku];
      if (l.cost === null && l.sourceLine.startsWith("item:") &&
          Number.isSafeInteger(estimate) && estimate > 0) {
        l.cost = estimate;
        l.estimatedCost = extended(estimate,l.qty);
      }
      if (within(l.day) && l.cost === null) {
        const group = unknownLines.get(l.sourceLine) || {
          qty: 0,
          net: 0,
          sku: l.sku,
        };
        group.qty += l.qty;
        group.net += l.net;
        unknownLines.set(l.sourceLine, group);
      }
      if (!within(l.day) && l.day !== today) continue;
      lines.push({
        ...ref,
        collection: "Other",
        ...bySku.get(l.sku),
        ...l,
        profit: l.cost === null ? null : l.net - extended(l.cost,l.qty),
      });
    }
    for (const group of unknownLines.values()) {
      if (group.qty !== 0 || group.net !== 0)
        unresolved.add([d.number || row.id, group.sku].join(" · "));
    }
  }
  for (const r of payments) {
    const day = ist(r.at);
    if (within(day) || day === today)
      receipts.push({
        id: r.id,
        number: r.number,
        day,
        time: clock(r.at),
        method: r.method.toUpperCase(),
        amount: Number(r.amount),
      });
  }
  for (const j of jobs) {
    const w = j.work,
      paid = sum(w.payments || [], "amount");
    const base = {
      id: j.id,
      kind: "Tailoring",
      service: j.kind === "bridal" ? "bridal" : "regular",
      number: w.orderId || j.reference,
      buyer: j.contact,
    };
    for (const p of w.payments || [])
      if (within(ist(p.at)))
        deposits.push({
          ...base,
          day: ist(p.at),
          method: p.method,
          amount: p.amount,
        });
    if (w.stage === "cancelled") continue;
    if (w.accepted && j.booked && within(ist(j.booked)))
      bookings[base.service].push({...base, day:ist(j.booked), amount:w.quote});
    if (w.accepted && w.quote > paid)
      balances.push({ ...base, due: w.quote - paid });
    if (w.stage === "delivered") continue;
    const alert = (flag, date) => tasks.push({ ...base, flag, date });
    if (w.promised && w.promised < today) alert("Overdue orders", w.promised);
    if (w.fitting === today) alert("Fittings today", today);
    if (j.consent && j.follow && j.follow <= today)
      alert("Enquiries to follow up", j.follow);
    if (w.stage === "ready_for_collection")
      alert("Ready for collection", w.promised);
  }
  const inRange = lines.filter((l) => within(l.day)),
    money = receipts.filter((r) => within(r.day));
  const missing = unresolved.size > 0;
  if (missing)
    warnings.add(
      "Gross profit unavailable. Missing historical unit cost for " +
        [...unresolved].join(", ") +
        ".",
    );
  if (unknown)
    warnings.add(
      "Stock value excludes " + unknown + " SKUs without a cost price.",
    );
  return {
    ...range,
    lines: inRange,
    receipts: money,
    stock,
    tasks,
    balances,
    deposits,
    bookings,
    customers,
    web,
    recent: recent.slice(0, 10),
    warnings: [...warnings],
    totals: {
      sales: sum(inRange, "net"),
      paid: sum(money, "amount"),
      todaySales: sum(
        lines.filter((l) => l.day === today),
        "net",
      ),
      todayPaid: sum(
        receipts.filter((r) => r.day === today),
        "amount",
      ),
      profit: missing
        ? null
        : sum(
            inRange.filter((line) => line.profit !== null),
            "profit",
          ),
      due: sum(balances, "due"),
      value,
      unknown,
    },
  };
}
export function websiteSummary(orders,{start,end,today},stocks=[]){
  const estimate=costLookup(stocks);
  const sales=[],receipts=[],balances=[];
  let unknownBalances=0;
  for(const o of orders){
    if(o.status==="Cancelled" || (o.status==="Pending"&&!o.paymentRecorded))continue;
    const base={number:o.orderId||o.enquiryId||String(o._id),tab:o.paymentRecorded?"enquiries":"orders",kind:"Website"};
    const day=ist(o.confirmedAt || o.createdAt),amount=Math.round(o.totalINR*100);
    if(!o.paymentRecorded&&((day>=start&&day<=end)||day===today)){
      const recorded=Number.isSafeInteger(o.merchandiseCostPaise);
      const cost=recorded?o.merchandiseCostPaise:estimate(o.items);
      sales.push({...base,day,time:clock(o.confirmedAt || o.createdAt),amount,
        profit:cost==null?null:amount-cost,
        ...(!recorded && {costOrder:String(o._id),revision:o.revision||0,
          estimatedCost:cost,name:(o.items||[]).map(i=>[i.title||i.productId,i.size,i.colour,"× "+i.quantity].filter(Boolean).join(" ")).join(", ")})
      });
    }
    for(const p of o.payments||[]){
      if(!p.at||!Number.isSafeInteger(p.amount))continue;
      const date=ist(p.at);
      if((date>=start&&date<=end)||date===today)
        receipts.push({...base,day:date,time:clock(p.at),method:p.method,amount:p.amount});
    }
    if(o.paymentRecorded)continue;
    if(o.paidPaise==null){unknownBalances++;continue}
    if(amount>o.paidPaise)balances.push({...base,day,due:amount-o.paidPaise});
  }
  return {sales:sales.filter(r=>r.day>=start&&r.day<=end),receipts:receipts.filter(r=>r.day>=start&&r.day<=end),
    balances,unknownBalances,todaySales:sum(sales.filter(r=>r.day===today),"amount"),todayPaid:sum(receipts.filter(r=>r.day===today),"amount")};
}

export async function report(pool, range) {
  const since = range.start + "T00:00:00+05:30";
  const db = await pool.connect();
  let stocks, sales, payments, jobs;
  try {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    stocks = (
      await db.query(`SELECT v.sku,v.size,v.colour,r.title,r."sourceId",i.quantity,i.quantity-i.reserved available,i."lowStockThreshold" threshold,coalesce(nullif(v."costPriceInr",0),r."costPriceInr") cost
 FROM "ProductReference" r JOIN "ProductVariant" v ON v."productId"=r.id LEFT JOIN "Inventory" i ON i."variantId"=v.id WHERE r."sourceType"='products'`)
    ).rows;
    sales = (
      await db.query(
        `SELECT s.id,i.snapshot,s.status,c."customerId" AS "customerCode",
 (SELECT jsonb_object_agg(l."skuSnapshot",round(l."costSnapshotInr"*100)) FROM "SaleItem" l WHERE l."saleId"=s.id AND l."skuSnapshot" IS NOT NULL) costs,
 (SELECT jsonb_object_agg(l."skuSnapshot",round(coalesce(nullif(v."costPriceInr",0),r."costPriceInr")*100))
 FROM "SaleItem" l JOIN "ProductReference" r ON r.id=l."productId"
 JOIN "ProductVariant" v ON v.id=l."variantId" AND v."productId"=r.id AND v.sku=l."skuSnapshot"
 WHERE l."saleId"=s.id AND l."costSnapshotInr"<=0) AS "catalogueCosts"
 FROM "Sale" s LEFT JOIN "Customer" c ON c.id=s."customerId" LEFT JOIN "Invoice" i ON i."saleId"=s.id WHERE s.status!='cancelled' AND
 (s."createdAt">=($1::timestamptz AT TIME ZONE 'UTC') OR i."updatedAt">=$1::timestamptz::timestamp OR (i.snapshot->>'due')::bigint>0 OR i.snapshot IS NULL) ORDER BY s."createdAt" DESC`,
        [since],
      )
    ).rows;
    payments = (
      await db.query(
        `SELECT s.id,s."invoiceNumber" AS number,p.method,round(p."amountInr"*100)*(CASE WHEN p.status='refunded' THEN -1 ELSE 1 END) AS amount,
 COALESCE(p."verifiedAt",p."createdAt")::timestamptz AS at FROM "Payment" p JOIN "Sale" s ON s.id=p."saleId"
 WHERE p.status IN ('verified','refunded') AND COALESCE(p."verifiedAt",p."createdAt")>=$1::timestamptz::timestamp ORDER BY at DESC`,
        [since],
      )
    ).rows;
    jobs = (
      await db.query(
        `SELECT e.id,e.reference,e.kind,e.contact,e.consent,to_char(e."followUp",'YYYY-MM-DD') AS follow,
 e.work-'history'-'measurements' AS work,t."createdAt" AT TIME ZONE 'UTC' AS booked
 FROM "Enquiry" e LEFT JOIN "TailoringOrder" t ON t.id=e."tailoringId" ORDER BY e."createdAt" DESC`,
      )
    ).rows;
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
  const dates = { $gte: new Date(since), $lt: new Date(Date.parse(range.end + "T00:00:00+05:30") + DAY) };
  const [confirmed, products, orders, invoices] = await Promise.all([
    Order.find({$or:[{status:{$nin:["Pending","Cancelled"]}},{paymentRecorded:true}]})
      .select("orderId enquiryId paymentRecorded createdAt confirmedAt madeToOrder totalINR status paidPaise payments.amount payments.method payments.at revision items.productId items.sellingUnit items.sku items.title items.quantity items.size items.colour +merchandiseCostPaise")
      .lean(),
    Product.find({ _id: { $in: stocks.map((s) => s.sourceId) } })
      .select("collections status img images isDemo salesChannels")
      .lean(),
    Order.find({
      status: "Delivered",
      $or: [{ deliveredAt: dates }, { deliveredAt: null, createdAt: dates }],
    })
      .select("orderId totalINR deliveredAt createdAt items.productId items.title items.quantity items.price")
      .lean(),
    invoiceRegister(pool),
  ]);
  const web = orders.map((o) => ({
    number: o.orderId || String(o._id),
    day: ist(o.deliveredAt || o.createdAt),
    items: (o.items || []).map(i => ({
      product: i.productId, name: i.title || i.productId, qty: i.quantity,
      amount: Math.round((i.price || 0) * 100) * i.quantity
    })),
    amount: Math.round(o.totalINR * 100),
  }));
  const operational=summarize(range,{stocks,sales,payments,jobs,products,web});
  const billed=invoiceSummary(invoices.filter(r=>r.day>=range.start&&r.day<=range.end));
  const today=invoiceSummary(invoices.filter(r=>r.day===range.today));
  // Preserve the earlier merchandise API during independent frontend/backend
  // deployments. The canonical invoice financials are a separate contract.
  const pendingPayments=confirmed.filter(o=>o.paymentRecorded && o.paidPaise>0).map(o=>({
    number:o.enquiryId||String(o._id), amount:o.paidPaise,tab:"enquiries",kind:"Website payment awaiting invoice",
  }));
  return {...operational,merchandiseTotals:operational.totals,
    financial:{...billed,todayBilled:today.billed,todayReceived:today.received},
    website:websiteSummary(confirmed,range,stocks),invoices,pendingPayments};

}
export async function businessReport(req, res) {
  res.set("Cache-Control", "private, no-store");
  const range = period(req.query);
  if (!range)
    return res
      .status(400)
      .json({ message: "Choose up to 366 days through today." });
  try {
    if (mode() !== "postgres")
      return res.status(409).json({
        message: "Set up PostgreSQL inventory to use the business dashboard.",
      });
    res.json(await report(database(), range));
  } catch (e) {
    console.error("Dashboard unavailable", e.code || e.name);
    res.status(503).json({
      message:
        "Dashboard data unavailable. Verify database connections and migrations.",
    });
  }
}
