import { settingsCache } from "./publicReadCache.js";
import { randomUUID } from "node:crypto";
import { database, mode } from "./inventory.js";
const methods = ["Cash", "UPI", "Card"];
const fields = {
  name: 42,
  address: 160,
  mapsUrl: 2048,
  handPieces: 500,
  weddingPieces: 500,
  hours: 100,
  phone: 22,
  whatsapp: 22,
  email: 120,
  instagram: 250,
  facebook: 250,
  logo: 500,
  terms: 350,
  returns: 600,
};
const fail = (message) => {
  throw Object.assign(Error(message), { status: 400 });
};
export function validate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail("Provide the business details.");
  const data = {};
  for (const [k, max] of Object.entries(fields)) {
    const s = input[k] ?? "";
    if (
      typeof s !== "string" ||
      s.length > max ||
      /[\x00-\x08\x0b-\x1f]/.test(s)
    )
      fail("Check " + k + ".");
    data[k] = s.trim();
  }
  if (!data.name || !data.address)
    fail("Business name and showroom address are required.");
  for (const k of ["phone", "whatsapp"])
    if (data[k]) {
      if (
        !/^\+?[\d ()-]+$/.test(data[k]) ||
        !/^[1-9]\d{6,14}$/.test(data[k].replace(/\D/g, ""))
      )
        fail("Enter " + k + " with country code.");
      if (k === "whatsapp") data[k] = data[k].replace(/\D/g, "");
    }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
    fail("Check the contact email.");
  if (data.mapsUrl) {
    let url;
    try { url = new URL(data.mapsUrl); } catch {}
    const host = url?.hostname;
    const path = url?.pathname;
    const maps = ["google.com","www.google.com","google.co.in","www.google.co.in","google.ca","www.google.ca","goo.gl"].includes(host) && /^\/maps(\/|$)/.test(path);
    const share = host === "maps.app.goo.gl" && path.length > 1;
    const direct = ["maps.google.com","maps.google.co.in","maps.google.ca"].includes(host) && (path === "/" || /^\/maps(\/|$)/.test(path));
    if (!url || url.protocol !== "https:" || url.username || url.password || url.port || !(maps || share || direct))
      fail("Paste a secure Google Maps location link.");
    data.mapsUrl = url.href;
  }
  for (const [k, domain] of Object.entries({
    logo: "res.cloudinary.com",
    instagram: "instagram.com",
    facebook: "facebook.com",
  })) {
    if (!data[k]) continue;
    let url;
    try {
      url = new URL(data[k]);
    } catch {}
    if (
      !url ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      ![domain, "www." + domain].includes(url.hostname) ||
      url.pathname === "/" ||
      (k === "logo" && !url.pathname.includes("/image/upload/"))
    )
      fail("Use a secure " + domain + " link for " + k + ".");
    data[k] = url.href;
  }
  for (const k of ["cad", "usd"]) {
    const rate = input[k];
    if (
      typeof rate !== "number" ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      rate > 100000
    )
      fail("Enter a positive INR amount for " + k.toUpperCase() + ".");
    data[k] = rate;
  }
  if (
    !Array.isArray(input.methods) ||
    !input.methods.length ||
    input.methods.some((m) => !methods.includes(m))
  )
    fail("Enable at least one payment method.");
  data.methods = methods.filter((m) => input.methods.includes(m));
  return data;
}
// A dedicated row avoids replacing unrelated settings and keeps the public projection explicit.
const rowId = "kc-business-v2";
export async function readBusiness(db) {
  const { rows } = await db.query(
    'SELECT "settingsJson" AS data FROM "BusinessSettings" WHERE id=$1',
    [rowId],
  );
  if (!rows.length) return { revision: "", values: {} };
  const { revision, values } = rows[0].data;
  return { revision, values: validate(values) };
}
export async function publicBusiness(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const { values } =
      mode() === "mongo" ? { values: {} } : await settingsCache.get("business", () => readBusiness(database()));
    const { terms, ...shop } = values;
    return res.json(shop);
  } catch {
    return res.status(503).json({ message: "Store settings unavailable." });
  }
}
export async function adminBusiness(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    if (mode() === "mongo")
      return res
        .status(409)
        .json({
          message: "Business settings require the PostgreSQL connection.",
        });
    const db = database();
    if (req.method === "GET") return res.json(await readBusiness(db));
    const { revision, values } = req.body || {};
    if (typeof revision !== "string") fail("Reload business settings.");
    const next = { revision: randomUUID(), values: validate(values) };
    const result = await db.query(
      `INSERT INTO "BusinessSettings" (id,"settingsJson","updatedAt")
 SELECT $1, $2::jsonb, now() WHERE $3::text='' OR EXISTS(SELECT 1 FROM "BusinessSettings" WHERE id=$1)
 ON CONFLICT(id) DO UPDATE SET "settingsJson"=EXCLUDED."settingsJson","updatedAt"=now()
 WHERE "BusinessSettings"."settingsJson"->>'revision'=$3`,
      [rowId, next, revision],
    );
    if (!result.rowCount)
      return res
        .status(409)
        .json({
          message:
            "Someone changed these settings. Reload and review before saving again.",
        });
    return res.json(next);
  } catch (e) {
    return res
      .status(e.status === 400 ? 400 : 503)
      .json({
        message:
          e.status === 400
            ? e.message
            : "Business settings could not be accessed. Try again.",
      });
  }
}
