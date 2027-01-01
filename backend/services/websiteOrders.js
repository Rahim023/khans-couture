import { validAmount,precision,extended,selection } from "../services/units.js";
import { phoneKey } from "./customerIdentity.js";
import { changeWithStock } from "./websiteStock.js";
import { StockError } from "./inventory.js";
import { costLookup, snapshotCost } from "./orderCosts.js";
import { createHash } from "node:crypto";
import { syncBag } from "./submittedBag.js";
import Order from "../models/orders.js";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import {
  normalizeProduct,
  normalizeSignature,
} from "../utils/normalizeProduct.js";
import { withStock, mode, database } from "./inventory.js";
import { previewItem } from "./demoCatalogue.js";
import { issueInvoice } from "./orderInvoice.js";
import { adminNumber, nextEnquiryId, nextOrderId } from "./idService.js";

class OrderIssue extends Error {}
function check(ok, message) {
  if (!ok) throw new OrderIssue(message);
}
function field(s = "", limit = 150) {
  check(typeof s === "string" && s.length <= limit, "Check the order details.");
  return s.trim();
}
export function priceLines(
  lines,
  products,
  requestOnly = false,
  checkUnavailable = false,
) {
  const sums = new Map();
  let total = 0;
  const items = lines.map((line) => {
    check(
      typeof line?.productId === "string" && line.productId.trim(),
      "Check the product reference.",
    );
    const p = products.get(line.productId);
    check(
      p &&
        !p.isDemo &&
        !previewItem(p._id) &&
        !["draft", "archived"].includes(p.status) &&
        p.salesChannels?.online !== false,
      "An item is no longer available online.",
    );
    const quantity = line.quantity,
      colour = field(line.colour),
      size = field(line.size),
      price = Number(p.price);
    check(
      validAmount(quantity,p.sellingUnit) && quantity > 0 && quantity <= 999,
      "Check item quantities.",
    );
    check(
      price > 0 && Number.isFinite(price) && price === line.price,
      "A price changed. Update your bag before continuing.",
    );
    const tracked = p.inventoryMode === "postgres";
    const variant = tracked
      ? p.variants.find(
          (v) => (v.size || "") === size && (v.colour || "") === colour,
        )
      : p;
    if (!tracked) {
      const shades = p.colours?.length ? p.colours : p.colors || [],
        sizes = p.sizes || [];
      const need =
        sizes.length &&
        p.stitchingType !== "unstitched" &&
        !p.collections?.includes("unstitched") &&
        !["discover", "unstitched"].includes(p.section);
      check(
        (!shades.length ? !colour : shades.includes(colour)) &&
          (size ? sizes.includes(size) : requestOnly || !need),
        "Check the size and colour in your bag.",
      );
    }
    if (checkUnavailable) {
      const available = tracked
        ? p.variants
            .filter(
              (v) =>
                (!size || v.size === size) && (!colour || v.colour === colour),
            )
            .reduce((sum, v) => sum + Number(v.stock || 0), 0)
        : Number(p.stock || 0);
      check(
        available < quantity,
        "This piece is available. Refresh the product and select your options.",
      );
    }
    if (requestOnly && tracked && !variant) {
      check(
        (!size || p.variants.some((v) => v.size === size)) &&
          (!colour || p.variants.some((v) => v.colour === colour)),
        "Check the requested variant.",
      );
    }
    const key = JSON.stringify([String(p._id), tracked ? variant?.sku : ""]);
    const count = precision((sums.get(key) || 0) + quantity);
    sums.set(key, count);
    check(
      requestOnly || (variant && count <= Number(variant.stock)),
      "This selection is unavailable or exceeds remaining stock.",
    );
    if (line.sku && !requestOnly)
      check(line.sku === variant.sku, "The selected SKU has changed.");
    total += extended(Math.round(price * 100),quantity);
    check(Number.isSafeInteger(total), "Order amount is too large.");
    return {
      productId: String(p._id),
      ...selection(p,line,check),
      sku: variant?.sku || "",
      title: p.title,
      price,
      quantity,
      size,
      colour,
      img: p.img || "",
    };
  });
  return { items, totalINR: total / 100 };
}
async function quote(lines, requestOnly = false, checkUnavailable = false) {
  check(
    Array.isArray(lines) && lines.length > 0 && lines.length <= 60,
    "Choose 1 to 60 items.",
  );
  return priceLines(
    lines,
    await catalogue(lines),
    requestOnly,
    checkUnavailable,
  );
}
async function catalogue(lines) {
  const ids = [...new Set(lines.map((l) => field(l?.productId)))];
  const found = await Product.find({
    _id: { $in: ids },
    isDemo: { $ne: true },
  }).lean();
  const products = new Map(
    (await withStock(found.map((p) => normalizeProduct(p)))).map((p) => [
      String(p._id),
      p,
    ]),
  );
  const missing = ids.filter((id) => !products.has(id));
  if (missing.length) {
    const signatures = await Signature.find({
      isDemo: { $ne: true },
      $or: [
        { _id: { $in: missing.filter((v) => /^[a-f0-9]{24}$/i.test(v)) } },
        {
          id: { $in: missing.filter((v) => /^\d{1,12}$/.test(v)).map(Number) },
        },
      ],
    }).lean();
    for (const s of signatures) {
      const p = normalizeSignature(s);
      products.set(String(s._id), p);
      if (s.id != null && !products.has(String(s.id)))
        products.set(String(s.id), p);
    }
  }
  return products;
}

// Compare each variant against sellable units, including repeated bag lines.
export async function availability(orders) {
  const pending = orders.filter(
    (o) => o.status === "Pending" && !o.paymentRecorded && o.items?.length,
  );
  if (!pending.length) return orders;
  const products = await catalogue(pending.flatMap((o) => o.items));
  for (const order of pending) {
    const allocated = new Map();
    for (const item of order.items) {
      const product = products.get(item.productId);
      const variant =
        product?.inventoryMode === "postgres"
          ? product.variants.find(
              (v) =>
                (v.size || "") === (item.size || "") &&
                (v.colour || "") === (item.colour || "") &&
                (!item.sku || item.sku === v.sku),
            )
          : product;
      const key = JSON.stringify([item.productId, variant?.sku]);
      const remaining = allocated.get(key) ?? Number(variant?.stock || 0);
      item.available =
        !!product &&
        !["draft", "archived"].includes(product.status) &&
        product.salesChannels?.online !== false &&
        remaining >= item.quantity;
      allocated.set(key, precision(remaining - item.quantity));
    }
    order.unavailable = order.items.some((i) => !i.available);
  }
  return orders;
}
function fail(res, e) {
  if (e instanceof OrderIssue || e instanceof StockError)
    return res.status(409).json({ message: e.message });
  console.error("Order operation failed", e.name, e.code);
  return res.status(503).json({
    message: "Could not confirm the change. Refresh orders before retrying.",
  });
}
export async function checkout(req, res) {
  try {
    const { key, items, note, address } = req.body || {};
    check(
      typeof key === "string" && /^[0-9a-f-]{36}$/i.test(key),
      "Invalid checkout reference.",
    );
    const unavailable = req.body.unavailable === true;
    check(
      !unavailable || (items?.length === 1 && !req.body.consume),
      "Request one unavailable piece at a time.",
    );
    const checkoutKey = req.user.id + ":" + key;
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          items,
          note,
          address,
          ...(unavailable ? { unavailable } : {}),
        }),
      )
      .digest("hex");
    const result = async (o) => {
      check(
        o.fingerprint === fingerprint,
        "The bag changed. Start a new request.",
      );
      check(
        o.status === "Pending",
        "This request was already handled. Check My orders.",
      );
      const bagSynced =
        req.body.consume === true
          ? await syncBag(o).catch(() => false)
          : undefined;
      return res.json({
        bagSynced,
        reference: o.enquiryId || o.orderId,
        status: o.status,
        totalINR: o.totalINR,
      });
    };
    const existing = await Order.findOne({ checkoutKey }).lean();
    if (existing) return await result(existing);
    const priced = await quote(items, unavailable, unavailable);
    const u = req.user;
    const data = {
      ...priced,
      enquiryId: await nextEnquiryId(),
      unavailable,
      checkoutKey,
      fingerprint,
      source: "Website",
      status: "Pending",
      paidPaise: 0,
      user: u._id,
      customer: {
        name: u.username,
        phone: "+" + phoneKey(u.phone, u.country),
        email: u.email,
        customerId: (await adminNumber(u)) || u.customerId,
        userId: u.id,
      },
      deliveryText: field(address, 1500),
      customerNote: field(note, 1000),
    };
    try {
      return await result(await Order.create(data));
    } catch (e) {
      if (e.code !== 11000) throw e;
      const previous = await Order.findOne({ checkoutKey }).lean();
      if (!previous) throw e;
      return await result(previous);
    }
  } catch (e) {
    return fail(res, e);
  }
}
export function orderChange(o, b, actor) {
  const status = b.status;
  const allowed = {
    Pending: ["Ordered", "Cancelled"],
    Ordered: ["Ordered", "Processing", "Shipped", "Delivered", "Cancelled"],
    Processing: ["Processing", "Shipped", "Delivered", "Cancelled"],
    Shipped: ["Shipped", "Delivered", "Out for Delivery"],
    "Out for Delivery": ["Out for Delivery", "Delivered"],
  };
  check(
    Object.hasOwn(allowed, o.status) && allowed[o.status].includes(status),
    "Select a valid next stage.",
  );
  const raw = field(b.payment || "", 15);
  check(
    !raw || /^\d{1,11}(\.\d{1,2})?$/.test(raw),
    "Check the payment amount.",
  );
  const amount = Math.round(Number(raw) * 100);
  const paid = (o.paidPaise || 0) + amount;
  check(paid <= Math.round(o.totalINR * 100), "Payment exceeds the balance.");
  check(
    status !== "Cancelled" || !paid,
    "Resolve the payment before cancelling this order.",
  );
  check(
    status !== "Delivered" ||
      o.paidPaise == null ||
      paid === Math.round(o.totalINR * 100),
    "Collect the balance before delivery.",
  );
  check(
    amount || status !== o.status,
    "Choose a new stage or enter a payment.",
  );
  const updates = { status };
  if (status === "Cancelled") {
    updates.cancelledReason = field(b.reason, 300);
    check(updates.cancelledReason, "Enter a cancellation reason.");
    updates.cancelledAt = new Date();
    updates.consulting = false;
  }
  if (status === "Delivered") updates.deliveredAt = new Date();
  const change = { $set: updates, $inc: { revision: 1 } };
  if (amount) {
    check(
      o.paidPaise != null &&
        b.received === true &&
        ["UPI", "Cash", "Card", "Bank transfer"].includes(b.method),
      "Confirm the received payment and method.",
    );
    updates.paidPaise = paid;
    change.$push = {
      payments: { amount, method: b.method, at: new Date(), actor },
    };
  }
  return change;
}
// Freeze costs at approval. Never guess missing historical costs from today's price.
export const websiteCost = (items, rows) => costLookup(rows)(items);
export async function manageWebsite(req, res) {
  try {
    const o = await Order.findById(req.params.id, "+consultationPlan").lean(),
      b = req.body || {};
    check(
      o && b.revision === (o.revision || 0),
      "Order changed. Refresh and try again.",
    );
    const pending = o.status === "Pending";
    const consulting = pending && b.status === "Consulting";
    const record = pending && b.status === "Payment received";
    const issue = pending && b.status === "Ordered";
    const actor = String(req.user._id);
    if (o.paymentRecorded)
      check(
        issue && !b.payment,
        "Generate the invoice for this payment first.",
      );
    if ((consulting || record || issue) && b.plan !== undefined)
      check(
        Array.isArray(b.plan) && b.plan.length === o.items.length &&
          b.plan.every(choice => ["stock", "make", "later"].includes(choice)),
        "Choose how to fulfil each piece.",
      );
    if (consulting)
      check(
        !b.payment &&
          (!o.consulting ||
            (b.plan && b.plan.some((choice, i) => choice !== o.consultationPlan?.[i])) ||
            (b.neededBy && b.neededBy !== o.neededBy) ||
            (b.deliveryText && b.deliveryText !== o.deliveryText)),
        "Update the pieces, requested date or delivery details, or choose another stage.",
      );
    const update = consulting
      ? { $set: { consulting: true }, $inc: { revision: 1 } }
      : orderChange(o, record ? { ...b, status: "Ordered" } : b, actor);
    if (consulting && b.plan) update.$set.consultationPlan = b.plan;
    if (o.consultationPlan && (record || issue || b.status === "Cancelled")) update.$unset = { consultationPlan: 1 };
    if ((record || consulting) && b.deliveryText)
      update.$set.deliveryText = field(b.deliveryText, 1500);
    if (pending && b.neededBy && !o.paymentRecorded) {
      const day = field(b.neededBy, 10);
      check(
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
          !isNaN(Date.parse(day)) &&
          new Date(day).toISOString().slice(0, 10) === day,
        "Check the requested date.",
      );
      update.$set.neededBy = day;
    }
    const filter = {
      _id: o._id,
      status: o.status,
      revision: o.revision ?? { $exists: false },
      stockTask: { $exists: false },
    };
    let movement, lines;
    if (issue && o.paymentRecorded) {
      const invoice = await issueInvoice(
        o.enquiryId || o.orderId,
        o.customer,
        o.items,
        Math.round(o.totalINR * 100),
        o.payments[0],
      );
      Object.assign(update.$set, {
        invoice,
        invoiceNumber: invoice.number,
        confirmedAt: new Date(),
        consulting: false,
        paymentRecorded: false,
        orderId: o.orderId || (await nextOrderId()),
      });
      if (o.deferred?.length) {
        // Publish the remaining request and the issued order together, even on retries.
        const next = await nextEnquiryId();
        let saved;
        await Order.db.transaction(async (session) => {
          const changed = await Order.findOneAndUpdate(
            filter,
            { ...update, $unset: { deferred: 1 } },
            { session, new: true },
          );
          check(changed, "Order changed. Refresh and try again.");
          await Order.create(
            [
              {
                enquiryId: next,
                parentEnquiry: o.enquiryId,
                checkoutKey: "split:" + o._id,
                customer: o.customer,
                user: o.user,
                source: "Website",
                status: "Pending",
                paidPaise: 0,
                customerNote: o.customerNote,
                deliveryText: o.deliveryText,
                neededBy: o.neededBy,
                items: o.deferred,
                totalINR:
                  o.deferred.reduce(
                    (s, i) => s + extended(Math.round(i.price * 100),i.quantity),
                    0,
                  ) / 100,
              },
            ],
            { session },
          );
          saved = changed;
        });
        return res.json(saved);
      }
    } else if (record || issue) {
      const payment = update.$push?.payments;
      check(
        payment?.amount > 0,
        "Confirm an advance or full payment to issue the invoice.",
      );
      const plan =
        b.plan ??
        o.consultationPlan ??
        o.items.map(() =>
          o.unavailable && b.manufacture === true ? "make" : "stock",
        );
      check(
        Array.isArray(plan) &&
          plan.length === o.items.length &&
          plan.every((x) => ["make", "stock", "later"].includes(x)) &&
          plan.some((x) => x !== "later") &&
          (record || !plan.includes("later")),
        "Choose at least one piece for payment.",
      );
      const kept = o.items.filter((_, i) => plan[i] !== "later");
      const deferred = o.items.filter((_, i) => plan[i] === "later");
      lines = o.items.filter((_, i) => plan[i] === "stock");
      if (lines.length) lines = (await quote(lines)).items;
      const priced = await quote(kept, true);
      const included = plan.filter((x) => x !== "later");
      priced.items.forEach((item, i) => (item.fulfilment = included[i]));
      const total = Math.round(priced.totalINR * 100);
      check(payment.amount <= total, "Payment exceeds the selected pieces.");
      const manufacture = plan.includes("make");
      Object.assign(update.$set, priced, {
        madeToOrder: manufacture,
        consulting: false,
      });
      if (record)
        Object.assign(update.$set, {
          status: "Pending",
          paymentRecorded: true,
          deferred,
        });
      else {
        const invoice = await issueInvoice(
          o.enquiryId || o.orderId,
          o.customer,
          priced.items,
          total,
          payment,
        );
        Object.assign(update.$set, {
          invoice,
          invoiceNumber: invoice.number,
          confirmedAt: payment.at,
        });
      }
      if (!manufacture)
        update.$set.merchandiseCostPaise = await snapshotCost(priced.items);
      if (lines.length && mode() === "postgres") {
        movement = "sale";
        update.$set.stockDeducted = true;
      } else if (issue && !o.orderId) update.$set.orderId = await nextOrderId();
    } else if (o.stockDeducted && b.status === "Cancelled") {
      movement = "return";
      update.$set.stockDeducted = false;
    }
    if (consulting) await availability([o]);
    const saved = movement
      ? await changeWithStock(
          filter,
          update,
          movement,
          String(req.user._id),
          lines,
        )
      : await Order.findOneAndUpdate(filter, update, {
          new: true,
          runValidators: true,
        });
    check(saved, "Order changed. Refresh and try again.");

    if (consulting) return res.json({ ...saved.toObject(), items: o.items, unavailable: o.unavailable });
    return res.json(saved);
  } catch (e) {
    return fail(res, e);
  }
}
export async function linkedTailoring(userId) {
  if (mode() !== "postgres") return [];
  return tailoringForAccount(database(), userId);
}
export async function tailoringForAccount(db, userId) {
  const { rows } = await db.query(
    `SELECT e.reference,e.work->'invoice'->>'date' AS issued,e.work->>'orderId' AS "orderId",e.work->'invoice'->>'number' AS "invoiceNumber",e.contact,e.phone,e.work->'invoice'->'lines'->0->>'name' AS garment,
 e.work->>'stage' AS stage,e.work->>'promised' AS promised,e."createdAt" AT TIME ZONE 'UTC' AS created,
 t."agreedPriceInr" AS total,t."advanceInr" AS paid
 FROM "Customer" c JOIN "TailoringOrder" t ON t."customerId"=c.id JOIN "Enquiry" e ON e."tailoringId"=t.id AND e."customerId"=c.id
 WHERE c."mongoUserId"=$1 AND e.work->>'accepted'='true'`,
    [String(userId)],
  );
  return rows.map((r) => ({
    _id: "custom-" + r.reference,
    orderId: r.orderId || r.reference,
    invoiceNumber: r.invoiceNumber,
    enquiryId: r.reference,
    custom: true,
    createdAt: r.issued || r.created,
    status: r.stage.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase()),
    promised: r.promised,
    customer: { name: r.contact, phone: r.phone },
    totalINR: Number(r.total),
    paidPaise: Math.round(Number(r.paid) * 100),
    items: [
      {
        title: r.garment || "Custom outfit",
        price: Number(r.total),
        quantity: 1,
      },
    ],
  }));
}
