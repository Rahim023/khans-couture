import { validAmount, precision } from "../services/units.js";
import { attributes, clean, settings } from "../services/catalogueSettings.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import Product from "../models/Products.js";
import {
  database,
  mode,
  openVariant,
  StockError,
} from "../services/inventory.js";
import { fields } from "../services/productFields.js";
import { nextSequence } from "../services/idService.js";
import { uploadImageDetails, verifyExistingProductImages } from "../services/imageUpload.js";
import { parseJsonProduct } from "../services/jsonProductImport.js";

// Keep upload receipts and recovery data out of all public product queries.
const Receipt = mongoose.model(
  "IntakePhoto",
  new mongoose.Schema(
    { _id: String, publicId: String, url: String },
    { timestamps: true },
  ),
);
const Job = mongoose.model(
  "ProductIntake",
  new mongoose.Schema(
    {
      _id: String,
      productId: String,
      signature: String,
      product: mongoose.Schema.Types.Mixed,
      options: Array,
      cost: Number,
      finished: Boolean,
    },
    { timestamps: true },
  ),
);
const sections = {
  bridals: "wedding",
  "ready-to-wear": "kurti",
  "luxury-pret": "signature",
  unstitched: "discover",
};
const digest = (v) => crypto.createHash("sha256").update(v).digest("hex");
function ensure(ok, msg) {
  if (!ok) throw new StockError(msg);
}
const sku = (code, i, count) =>
  count === 1 ? code : code + "-" + String(i + 1).padStart(2, "0");
function error(res, e) {
  if (e instanceof StockError)
    return res.status(e.status).json({ message: e.message });
  return res.status(503).json({
    message: "Could not finish this product. Retry with the same details.",
  });
}
export async function receivePhoto(req, res) {
  try {
    ensure(mode() !== "mongo", "Enable setup or postgres inventory first.");
    const b = req.file?.buffer;
    ensure(
      b?.length >= 12 &&
        (b.subarray(0, 3).toString("hex") === "ffd8ff" ||
          b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ||
          (b.toString("ascii", 0, 4) === "RIFF" &&
            b.toString("ascii", 8, 12) === "WEBP")),
      "Choose a JPG, PNG or WebP photo.",
    );
    const hash = digest(b),
      _id = req.user._id + ":" + hash;
    if (!(await Receipt.exists({ _id }))) {
      const [asset] = await uploadImageDetails(
        [req.file],
        "khans_couture/products",
      );
      await Receipt.updateOne(
        { _id },
        { $setOnInsert: asset },
        { upsert: true },
      );
    }
    res.json({ hash });
  } catch (e) {
    error(res, e);
  }
}
export function parseEntry(body) {
  const { id, photos, variants, cost } = body;
  const cloth = Array.isArray(body.collections) && body.collections.includes("unstitched");
  const kind = cloth ? body.unstitchedType ?? "suit" : null;
  ensure(!cloth || ["suit","fabric","dupatta"].includes(kind), "Choose a valid unstitched type.");
  const measured = cloth && kind !== "suit";
  const unit = measured ? "metre" : "piece";
  ensure(
    typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id),
    "Missing entry ID.",
  );
  ensure(
    Array.isArray(photos) &&
      photos.length &&
      photos.length <= 40 &&
      photos.every((v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v)),
    "Choose 1–40 uploaded photos.",
  );
  ensure(
    Array.isArray(variants) && variants.length && variants.length <= 100,
    "Choose 1–100 stock entries.",
  );
  const seen = new Set();
  const options = variants.map((v) => {
    const size = clean("size", v?.size),
      colour = clean("colour", v?.colour),
      quantity = v?.quantity;
    ensure(
      validAmount(quantity, unit) && (!measured || !size) && quantity <= 999999999,
      "Use whole pieces or metres with up to two decimals and no size.",
    );
    const key = JSON.stringify([size, colour]).toLowerCase();
    ensure(!seen.has(key), "Duplicate size and colour.");
    seen.add(key);
    return { size, colour, quantity };
  });
  ensure(
    options.every(
      (v) =>
        !!v.size === !!options[0].size && !!v.colour === !!options[0].colour,
    ),
    "Use consistent sizes and colours.",
  );
  const stock = precision(options.reduce((n, v) => n + v.quantity, 0));
  let data;
  try {
    data = fields(
      {
        title: body.title,
        category: measured ? (kind === "fabric" ? "Fabric" : "Dupatta") : clean("category", body.category) || "Garment",
        description: body.description,
        price: body.price,
        sellingUnit: unit,
        status: body.status,
        collections: body.collections,
        stock,
      },
      true,
    );
  } catch (e) {
    throw new StockError(e.message);
  }
  const key = data.collections?.[0];
  ensure(
    key &&
      ["draft", "published", "archived"].includes(data.status) &&
      (data.price > 0 || (data.status === "draft" && stock === 0)),
    "Check collection, status and selling price.",
  );
  ensure(
    (stock === 0 && (cost == null || cost === "")) ||
      (["number", "string"].includes(typeof cost) &&
        /^\d{1,10}(\.\d{1,2})?$/.test(String(cost))),
    "Enter a valid cost price.",
  );
  ensure(
    !stock || Number(cost) > 0,
    "Enter a positive cost for stocked products.",
  );
  return {
    id,
    photos,
    options,
    cost: cost == null || cost === "" ? null : Number(cost),
    data: {
      ...data,
      section: sections[key],
      ...(cloth ? {unstitchedType:kind, stitchingType:"unstitched"} : {}),
      ...attributes(measured ? {...body, category:data.category, bottom:"", dupatta:""} : body),
      sizes: [...new Set(options.map((v) => v.size).filter(Boolean))],
      colours: [...new Set(options.map((v) => v.colour).filter(Boolean))],
    },
  };
}
async function prepare(entry, owner, client) {
  const { data, photos, options, cost, id } = entry;
  let images;
  if (entry.importedImages) {
    try {
      images = await verifyExistingProductImages(entry.importedImages);
    } catch {
      throw new StockError("Could not verify the Cloudinary product images. Check that the uploaded URLs are current.");
    }
  } else {
    const keys = photos.map((v) => owner + ":" + v);
    const records = await Receipt.find({ _id: { $in: keys } }).lean();
    images = keys.map((k, i) => {
      const photo = records.find((v) => v._id === k);
      ensure(photo, "A photo has not been uploaded.");
      return {
        url: photo.url,
        publicId: photo.publicId,
        isPrimary: i === 0,
        displayOrder: i,
        type: i ? "other" : "front",
        alt: data.title,
      };
    });
  }
  const { prefixes } = await settings();
  const prefix = "KC-" + prefixes[data.collections[0]] + "-";
  let code;
  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate =
      prefix + String(await nextSequence("product-" + prefix)).padStart(4, "0");
    if (await Product.exists({ productCode: candidate })) continue;
    const taken = await client.query(
      'SELECT 1 FROM "ProductReference" WHERE "productCode"=$1 UNION ALL SELECT 1 FROM "ProductVariant" WHERE sku=ANY($2::text[])',
      [candidate, options.map((_, i) => sku(candidate, i, options.length))],
    );
    if (!taken.rowCount) {
      code = candidate;
      break;
    }
  }
  ensure(code, "Check the product code sequence.");
  const product = {
    ...data,
    _id: crypto.randomUUID(),
    schemaVersion: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
    productCode: code,
    images,
    img: images[0].url,
  };
  await new Product(product).validate();
  return Job.create({
    _id: entry.importedImages ? "json:" + id : owner + ":" + id,
    signature: digest(JSON.stringify(entry)),
    productId: product._id,
    product,
    options,
    cost,
  });
}
export async function saveEntry(req, res) {
  return saveParsedEntry(req, res, () => parseEntry(req.body || {}));
}
export async function saveJsonEntry(req, res) {
  return saveParsedEntry(req, res, async () => {
    let parsed;
    try {
      parsed = parseJsonProduct(req.body?.product, process.env.CLOUDINARY_CLOUD_NAME);
    } catch (e) {
      throw new StockError(e.message);
    }
    const entry = parseEntry(parsed.body);
    if (parsed.sourceId && await Product.exists({ _id: parsed.sourceId }))
      throw new StockError("This product already exists in the catalogue. Manage its inventory rather than importing it again.", 409);
    return { ...entry, data: { ...entry.data, ...parsed.extra }, importedImages: parsed.images };
  });
}
async function saveParsedEntry(req, res, parse) {
  let client,
    transaction = false;
  try {
    ensure(mode() !== "mongo", "Enable setup or postgres inventory first.");
    const entry = await parse(),
      owner = String(req.user._id),
      key = entry.importedImages ? "json:" + entry.id : owner + ":" + entry.id;
    client = await database().connect();
    await client.query("BEGIN");
    transaction = true;
    // Serialize retries of a product, including a retry following a lost response.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
    const job =
      (await Job.findById(key)) || (await prepare(entry, owner, client));
    ensure(
      job.signature === digest(JSON.stringify(entry)),
      "These details changed after submission. Resume the saved upload.",
    );
    const p = job.product,
      skus = entry.options.map((_, i) =>
        sku(p.productCode, i, entry.options.length),
      );
    const exists = await client.query(
      'SELECT id FROM "ProductReference" WHERE "sourceType"=\'products\' AND "sourceId"=$1',
      [p._id],
    );
    if (!exists.rowCount && !job.finished) {
      for (const [i, v] of entry.options.entries()) {
        const row = await openVariant(client, p, { ...v, sku: skus[i] });
        await client.query(
          'INSERT INTO "StockMovement" (id,"inventoryId",type,quantity,reason,"adminId") VALUES ($1,$2,\'opening\',$3,$4,$5)',
          [
            crypto.randomUUID(),
            row.id,
            v.quantity,
            "Catalogue opening balance",
            owner,
          ],
        );
      }
      await client.query(
        'UPDATE "ProductReference" SET "costPriceInr"=$1 WHERE "sourceId"=$2 AND "sourceType"=\'products\'',
        [entry.cost, p._id],
      );
    }
    await client.query("COMMIT");
    transaction = false;
    // The shop can see the product only after all stock rows have committed.
    // Replaying the same job after a Mongo outage completes just this step.
    if (!job.finished) {
      await Product.updateOne(
        { _id: p._id },
        { $setOnInsert: p },
        { upsert: true, runValidators: true, timestamps: false },
      );
      await Job.updateOne({ _id: key }, { $set: { finished: true } });
    }
    res.json({ id: p._id, code: p.productCode, skus, status: p.status });
  } catch (e) {
    if (transaction) await client.query("ROLLBACK").catch(() => {});
    error(res, e);
  } finally {
    client?.release();
  }
}

// Indicative only. Never consume or reserve a number during preview.
export async function previewCodes(req, res) {
  try {
    const { prefixes } = await settings();
    const keys = Object.keys(prefixes);
    const counts = await mongoose
      .model("Sequence")
      .find({
        _id: { $in: keys.map((k) => "product-KC-" + prefixes[k] + "-") },
      })
      .lean();
    res.json(
      Object.fromEntries(
        keys.map((k) => {
          const prefix = "KC-" + prefixes[k] + "-";
          const last =
            counts.find((c) => c._id === "product-" + prefix)?.value || 0;
          return [k, { prefix, next: last + 1 }];
        }),
      ),
    );
  } catch (e) {
    error(res, e);
  }
}
