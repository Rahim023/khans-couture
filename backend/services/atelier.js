import { randomUUID, createHash } from "node:crypto";
import { issueInvoice } from "./orderInvoice.js";
import { nextEnquiryId, nextOrderId } from "./idService.js";
import { SaleError } from "./pos.js";
import {
  resolveContact,
  contactNumber,
  phoneKey,
  addCustomer,
} from "./studioCustomers.js";

export function requireValue(ok, message) {
  if (!ok) throw new SaleError(message);
}
const stages = [
  "new_enquiry",
  "consultation",
  "quotation_sent",
  "advance_received",
  "measurements_confirmed",
  "fabric_preparation",
  "embroidery",
  "stitching",
  "quality_check",
  "ready_for_collection",
  "delivered",
  "cancelled",
];
const production = stages.slice(3, -1);
function clean(v, max = 120) {
  requireValue(
    typeof v === "string" && v.length <= max,
    "Please check the text length.",
  );
  return v.trim();
}
function date(v) {
  if (!v) return null;
  requireValue(
    typeof v === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(v) &&
      !isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Choose a valid date.",
  );
  return v;
}
function cash(v) {
  if (v === "" || v == null) return 0;
  requireValue(
    typeof v === "string" && /^\d{1,9}(\.\d{1,2})?$/.test(v),
    "Enter an INR amount with up to two decimal places.",
  );
  return Math.round(Number(v) * 100);
}
// Keep the original Garment field compatible with existing drafts and enquiries.
export function garments(details) {
  const keys = Object.keys(details).filter(k=>/^Item \d+$/.test(k));
  requireValue(keys.length <= 9,"Choose up to ten items per order.");
  const items = [details.Garment];
  for(let i=2; i<=keys.length+1; i++){
    const name=clean(details["Item "+i],80);
    requireValue(name,"Enter a garment for each item.");
    items.push(name);
  }
  return items;
}
function fields(value) {
  requireValue(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length <= 85,
    "Check the form details.",
  );
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      requireValue(
        k.length > 0 &&
          k.length <= 80 &&
          !["__proto__", "constructor", "prototype"].includes(k) &&
          ["string", "number", "boolean"].includes(typeof v),
        "Invalid form field.",
      );
      return [k, clean(String(v), 600)];
    }),
  );
}
export async function tx(pool, fn) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
export function validKey(key) {
  requireValue(
    typeof key === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key),
    "Invalid request key.",
  );
  return key;
}
export async function capture(db, body, staff, accountId = null, batch = null, storefrontAdminId = null) {
  const key = validKey(body?.key),
    kind = body.kind,
    d = fields(body.details);
  const name = clean(d["Full name"] || "", 100),
    phone = contactNumber(d["WhatsApp number"] || "");
  requireValue(
    ["regular", "bridal"].includes(kind) && name && d.Garment,
    "Provide name, garment and order type.",
  );
  garments(d);
  const need = date(d["Needed by"]),
    event = date(d["Wedding date"]),
    fitting = date(d["Preferred fitting date"]);
  if (kind === "bridal") {
    requireValue(
      need && event && need <= event,
      "Bridal orders need a wedding date and an earlier or same-day delivery date.",
    );
    requireValue(
      !fitting || fitting <= need,
      "Fitting must be on or before delivery.",
    );
  }
  const source = staff ? "showroom" : "website",
    consent = body.consent === true;
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        source,
        kind,
        d,
        consent,
        staff ? body.customerKey : accountId || storefrontAdminId,
        ...(batch ? [batch.digest] : []),
      ]),
    )
    .digest("hex");
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [key]);
  const existing = (
    await db.query(
      'SELECT reference,fingerprint FROM "Enquiry" WHERE "requestKey"=$1',
      [key],
    )
  ).rows[0];
  if (existing) {
    requireValue(
      existing.fingerprint === fingerprint,
      "Details changed. Please review and submit again.",
    );
    return { reference: existing.reference };
  }
  const c = accountId ? await resolveContact(db,accountId) :
    staff && body.customerKey
      ? await resolveContact(db, clean(body.customerKey))
      : null;
  if (c)
    requireValue(
      phoneKey(c.phone) === phoneKey(phone),
      accountId ? "Use your account phone number with its country code, or update it in My account." : "The selected customer’s number differs.",
    );
  const ref = await nextEnquiryId();
  const work = {
    // A storefront admin owns this request without becoming a showroom customer.
    ...(storefrontAdminId ? { storefrontAdminId } : {}),
    ...(batch ? { photos: await batch.upload() } : {}),
    stage: "new_enquiry",
    contacted: false,
    history: [
      {
        stage: "new_enquiry",
        at: new Date().toISOString(),
        actor: staff || "Website",
      },
    ],
    payments: [],
  };
  await db.query(
    `INSERT INTO "Enquiry"(id,reference,"requestKey",fingerprint,kind,source,contact,phone,details,consent,"customerId",work,"followUp","createdAt","updatedAt")
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $10 THEN (now() AT TIME ZONE 'Asia/Kolkata')::date+1 END,now() AT TIME ZONE 'UTC',now() AT TIME ZONE 'UTC')`,
    [
      randomUUID(),
      ref,
      key,
      fingerprint,
      kind,
      source,
      name,
      phone,
      d,
      consent,
      c?.id || null,
      work,
    ],
  );
  return { reference: ref };
}
export async function updateJob(db, id, b, actor) {
  const {
    rows: [r],
  } = await db.query('SELECT * FROM "Enquiry" WHERE id=$1 FOR UPDATE', [id]);
  requireValue(
    r && r.version === b.version,
    "Another change was saved. Reload this enquiry before continuing.",
  );
  const w = r.work;
  let stage = b.stage;
  const previous = w.stage, details = r.details;
  if(b.addItems!==undefined){
    requireValue(!w.invoice && !r.tailoringId && Array.isArray(b.addItems) && b.addItems.length>0 && b.addItems.length<=9,"Items can only be added before invoicing.");
    const start=garments(details).length+1;
    b.addItems.forEach((value,i)=>{details["Item "+(start+i)]=clean(value,80)});
  }
  const pieces=garments(details);
  requireValue(stages.includes(stage), "Choose a valid stage.");
  const follow = date(b.followUp),
    promised = date(b.promised),
    fitting = date(b.fitting);
  requireValue(
    !promised ||
      !details["Wedding date"] ||
      promised <= details["Wedding date"],
    "Promised delivery falls after the wedding.",
  );
  requireValue(
    !promised || !fitting || fitting <= promised,
    "Fitting falls after promised delivery.",
  );
  const quote = cash(b.quote),
    amount = cash(b.payment),
    paid = w.payments.reduce((n, v) => n + v.amount, 0) + amount;
  requireValue(quote >= paid, "Payments cannot exceed the quoted price.");
  const note = clean(b.note || "", 800);
  if (stage === "cancelled" && previous !== stage)
    requireValue(note, "Add a reason for cancellation.");
  if (stage === "quotation_sent")
    requireValue(quote > 0, "Add the quoted price first.");
  if (stage === "advance_received")
    requireValue(paid > 0, "Record a payment first.");
  if (["delivered", "cancelled"].includes(previous) && stage !== previous)
    requireValue(note, "Give a reason for reopening.");
  if (amount) {
    requireValue(
      ["Cash", "Card", "UPI"].includes(b.method) &&
        b.received === true &&
        stage !== "cancelled",
      "Confirm the payment received.",
    );
    w.payments.push({
      amount,
      method: b.method,
      at: new Date().toISOString(),
      actor,
    });
  }
  const measurements = clean(b.measurements || "", 1800),
    assignment = clean(b.assigned || "", 100);
  const current = r.customerId;
  let customer = current;
  if (!current && b.customerKey) {
    const c =
      b.customerKey === "new"
        ? await addCustomer(db, r.contact, r.phone)
        : await resolveContact(db, clean(b.customerKey));
    requireValue(
      c && phoneKey(c.phone) === phoneKey(r.phone),
      "Choose a customer with the same phone number.",
    );
    customer = c.id;
  }
  const accepted = w.accepted || b.accepted === true;
  if (accepted && !r.tailoringId)
    requireValue(paid > 0, "Record a confirmed advance or full payment to issue the invoice.");
  if (w.invoice) {
    requireValue(quote === w.invoice.total, "An invoiced price cannot be changed.");
    requireValue(stage !== "cancelled", "Resolve the payment before cancellation.");
    requireValue(!["new_enquiry","consultation","quotation_sent"].includes(stage) || stage === previous,
      "Select a production stage for this invoiced order.");
  }
  if (production.includes(stage))
    requireValue(accepted, "Confirm customer approval before starting work.");
  if (accepted || paid) {
    requireValue(
      customer && promised && quote > 0 && accepted,
      "Select a customer, agreed price, approval and promised date first.",
    );
  }
  if (stage === "delivered")
    requireValue(
      paid === quote,
      "Collect the remaining balance before delivery.",
    );
  if (stage === "cancelled" && previous !== stage && paid)
    requireValue(note, "Record how the advance was handled in the notes.");
  if (!r.consent && follow)
    throw new SaleError("Follow-up permission was not given.");
  const consent = r.consent && b.stopContact !== true;
  if (accepted && !r.tailoringId) {
    if (["new_enquiry","consultation","quotation_sent"].includes(stage)) stage = "advance_received";
    requireValue(stage !== "cancelled", "A cancelled enquiry cannot be invoiced.");
    const {rows:[buyer]}=await db.query('SELECT "customerId" FROM "Customer" WHERE id=$1',[customer]);
    w.invoice = await issueInvoice(r.reference, { name: r.contact, phone: r.phone,customerId:buyer?.customerId },
      [{ title: pieces.join(" + "), quantity: 1, price: quote / 100 }], quote, w.payments[0], db, r.source);
    w.orderId = await nextOrderId();
  }
  Object.assign(w, {
    stage,
    accepted,
    quote,
    assigned: assignment,
    measurements,
    promised,
    fitting,
    contacted: !!b.contacted,
  });
  w.history.push({
    at: new Date().toISOString(),
    actor,
    stage,
    note,
    quote,
    paid,
    contacted: w.contacted,
    assigned: assignment,
    promised,
    fitting,
    followUp: consent ? follow : null,
    stopContact: !consent,
  });
  let job = r.tailoringId;
  if (accepted) {
    job = job || randomUUID();
    await db.query(
      `INSERT INTO "TailoringOrder"(id,"customerId",status,"agreedPriceInr","advanceInr","promisedDate","updatedAt")
   VALUES($1,$2,$3,$4,$5,$6,now()) ON CONFLICT(id) DO UPDATE SET status=excluded.status,"agreedPriceInr"=excluded."agreedPriceInr","advanceInr"=excluded."advanceInr","promisedDate"=excluded."promisedDate","updatedAt"=now()`,
      [
        job,
        customer,
        stage,
        (quote / 100).toFixed(2),
        (paid / 100).toFixed(2),
        promised,
      ],
    );
    const measure = Object.fromEntries(
      Object.entries(details).filter(([k]) =>
        [
          "Measurements",
          "Size",
          "Units",
          "Shoulder",
          "Bust",
          "Waist",
          "Hip",
          "Armhole",
          "Sleeve length",
          "Front neck depth",
          "Back neck depth",
          "Shirt length",
          "Thigh",
          "Trouser length",
          "Ankle opening",
          "Inseam",
          "Bottom circumference",
          "Lehenga length",
        ].includes(k),
      ),
    );
    for(const [index,piece] of pieces.entries()) await db.query(
      `INSERT INTO "TailoringOrderItem"(id,"tailoringId","outfitType","fabricPreference","measurementsJson",notes)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET "measurementsJson"=excluded."measurementsJson"`,
      [
        index ? job+":"+index : job,
        job,
        piece,
        details.Fabric || details["Fabric preference"] || null,
        { ...measure, confirmed: measurements },
        details["Special instructions"] || null,
      ],
    );
  }
  await db.query(
    `UPDATE "Enquiry" SET work=$1,details=$7,version=version+1,"updatedAt"=now() AT TIME ZONE 'UTC',"customerId"=$2,"tailoringId"=$3,"followUp"=$4,consent=$5 WHERE id=$6`,
    [
      w,
      customer,
      job,
      consent && !["cancelled", "delivered"].includes(stage) ? follow : null,
      consent,
      id,details,
    ],
  );
  return { reference: r.reference, orderId: w.orderId, invoiceNumber: w.invoice?.number };
}


// Expose only customer-visible milestones. Staff notes, actors and measurements stay private.
export async function customerEnquiries(db,userId) {
 const {rows}=await db.query(`SELECT e.reference,e.kind,e.source,e.details AS details,
 substring(e.details->>'Product link' from '/product/([a-zA-Z0-9_-]+)$') AS "productId",
 e."createdAt" AT TIME ZONE 'UTC' AS created, e.work, e."tailoringId" IS NOT NULL AS booked
 FROM "Enquiry" e LEFT JOIN "Customer" c ON e."customerId"=c.id
 WHERE (c."mongoUserId"=$1 OR e.work->>'storefrontAdminId'=$1) AND NOT (e.work ? 'bookingDigest') ORDER BY e."updatedAt" DESC`,[String(userId)]);
 return rows.map(({work:w,booked,details,...row})=>{
 const confirmed=booked && !!w.accepted;
 const payments=(w.payments||[]).map(({at,amount,method})=>({at,amount,method}));
 const history=[];
 for(const {stage,at} of w.history||[]){
 if(stage && stage!==history.at(-1)?.stage)history.push({stage,at});
 }
 const names = details ? garments(details) : [row.garment];
 return {...row,garment:names.join(" · "),pieces:names.map(title=>({title})),confirmed,orderId:w.orderId,invoiceNumber:w.invoice?.number,stage:w.stage,history,
 photos:(w.photos||[]).map(({group,at})=>({group,at})),
 quote:confirmed||w.stage==="quotation_sent"?w.quote:null,
 promised:confirmed?w.promised:null,fitting:confirmed?w.fitting:null,
 payments:confirmed?payments:[]};
 });
}

// The desk keeps its internal reference for the existing work history. No
// unconfirmed enquiry or orphan visitor is published if any part fails.
export async function showroomOrder(db, body, actor) {
  const key = validKey(body?.key);
  const digest = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[key]);
  const prior = (await db.query('SELECT reference, work FROM "Enquiry" WHERE "requestKey"=$1',[key])).rows[0];
  if (prior) {
    requireValue(prior.work.bookingDigest === digest,"This booking was saved with different details. Reload the desk.");
    return {reference:prior.reference,orderId:prior.work.orderId,invoiceNumber:prior.work.invoice.number};
  }
  const fresh = body.customerKey === "new";
  const customer = fresh ? await addCustomer(db,body.name,body.phone,body.email) :
    await resolveContact(db,clean(body.customerKey));
  requireValue(customer && body.received === true && cash(body.payment)>0,"Select a customer and confirm payment.");
  const details = {...body.details,"Full name":customer.name,"WhatsApp number":customer.phone};
  const {reference} = await capture(db,{key,kind:body.kind,customerKey:fresh?customer.key:body.customerKey,
    details,consent:body.consent},actor);
  const {rows:[job]} = await db.query('UPDATE "Enquiry" SET work=work || jsonb_build_object(\'bookingDigest\',$1::text) WHERE reference=$2 RETURNING id,version',[digest,reference]);
  return updateJob(db,job.id,{version:job.version,accepted:true,stage:"advance_received",contacted:true,
    quote:body.quote,payment:body.payment,received:true,method:body.method,
    promised:details["Needed by"], fitting:details["Preferred fitting date"], assigned:body.assigned},actor);
}
