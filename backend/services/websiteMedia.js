import { database, mode } from "./inventory.js";
import { readBusiness } from "./businessSettings.js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const originals = JSON.parse(
  readFileSync(new URL("./websiteOriginals.json", import.meta.url)),
);
export const Media =
  mongoose.models.WebsiteMedia ||
  mongoose.model(
    "WebsiteMedia",
    new mongoose.Schema(
      {
        _id: String,
        revision: Number,
        library: Array,
        slots: Array,
      },
      { versionKey: false, minimize: false, collection: "websiteMedia" },
    ),
  );

export function initialMedia() {
  const library = Object.entries(originals).map(([id, data]) => ({
    id,
    ...data,
    name: id.replaceAll("-", " "),
    original: true,
  }));
  const slots = [];
  const add = (group, key, label, ids, ratio = "4/3") => {
    const initial = ids
      .split(" ")
      .filter(Boolean)
      .map((id) => ({ id }));
    slots.push({
      group,
      key,
      multiple: ["gallery", "storyGallery"].includes(key),
      label,
      initial,
      live: initial,
      ratio,
      history: [],
    });
  };
  add("Homepage", "hero", "Desktop hero", "hero", "2/1");
  add("Homepage", "heroMobile", "Mobile hero", "hero", "1/1");
  add("Homepage", "evening", "The evening edit", "pret");
  add("Homepage", "bespoke", "Custom order banner", "design");
  add(
    "Homepage",
    "gallery",
    "Instagram gallery",
    "embroidery rose unstitched kesar bridal ivory",
    "1/1",
  );
  for (const [id, name] of Object.entries({
    bridal: "Bridal",
    ready: "Ready to Wear",
    unstitched: "Unstitched",
    pret: "Luxury Prêt",
  }))
    add("Collections", "tile-" + id, name, id, "4/5");
  add("Collections", "ceremony", "Bridal banner", "ceremony", "21/9");
  add("Collections", "shopDetail", "Hand embroidery", "embroidery");
  for (const [
    i,
    id,
  ] of "sketch fabric pattern embroidery stitching fitting wrap"
    .split(" ")
    .entries())
    add("Craftsmanship", "craft-" + id, i + 1 + " · " + id, id, "1/1");
  add("Our Story", "storyCover", "From Bareilly to Nawanshahr", "embroidery");
  add("Our Story", "storyFit", "Where a fitting begins", "pattern", "1/1");
  add("Our Story", "storyGallery", "Story gallery", "", "16/9");
  add("Our Story", "storyCloth", "Cloth, colour and handwork", "fabric", "1/1");
  for (const [id, name] of Object.entries({
    login: "Login",
    signup: "Sign up",
    reset: "Password recovery",
  }))
    add("Account", id, name, "hero", "16/9");
  add("Account", "pass", "Member card", "embroidery", "2/1");
  add("Account", "journal", "My enquiries", "design", "2/1");
  add("Account", "review", "Review invitation", "embroidery", "4/5");
  for (const id of "bridal sketch design fabric embroidery pattern wrap".split(
    " ",
  ))
    add(
      "Atelier",
      "order-" + id,
      id === "bridal" ? "Bridal consultation" : "Custom · " + id,
      id,
    );
  for (const id of ["bridal", "sketch", "embroidery"])
    add("Atelier", "draft-" + id, "Enquiry thumbnail · " + id, id, "1/1");
  add(
    "Atelier",
    "swatches",
    "Fabric swatches · 3 × 3 sheet",
    "atelier-swatches",
    "12/7",
  );
  add("Atelier", "measure", "Measurement guide", "measure", "4/7");
  for (const [id, name] of Object.entries({
    sketch: "FAQs",
    fabric: "Shipping",
    fitting: "Returns & exchanges",
  }))
    add("Customer care", "care-" + id, name, id);
  add("Brand", "logo", "Website monogram", "monogram", "2/1");
  add("Brand", "mark", "Login, admin and invoice monogram", "monogram", "2/1");
  return { _id: "website", revision: 0, library, slots };
}
export class MediaError extends Error {}
function requireOk(value, message) {
  if (!value) throw new MediaError(message);
}
export async function readMedia() {
  const saved = await Media.findById("website").lean();
  if (saved) return saved;
  const initial = initialMedia();
  // Import a logo configured before the media library existed. Never ingest
  // product or customer photos, or delete a separately managed cloud asset.
  if (mode() !== "mongo") {
    const { values } = await readBusiness(database());
    if (values.logo) {
      const logo = initial.slots.find((s) => s.key === "logo");
      const existing = initial.library.find((a) => a.url === values.logo);
      if (!existing)
        initial.library.push({
          id: "businessLogo",
          name: "Business settings logo",
          url: values.logo,
          original: true,
          local: "/kc/monogram.png",
        });
      logo.live = [{ id: existing?.id ?? "businessLogo" }];
      logo.initial = logo.live;
    }
  }
  return await Media.findOneAndUpdate(
    { _id: "website" },
    { $setOnInsert: initial },
    { upsert: true, new: true },
  ).lean();
}
export function published(doc) {
  const images = new Map(doc.library.map((a) => [a.id, a]));
  return Object.fromEntries(
    doc.slots.map((s) => [
      s.key,
      s.live.map(({ id, x, y, alt }) => {
        const a = images.get(id);
        return { id, url: a.url, local: a.local, x, y, alt };
      }),
    ]),
  );
}
function validate(doc, slot, items) {
  requireOk(
    Array.isArray(items) && items.length <= (slot.multiple ? 24 : 1),
    "Check the number of images.",
  );
  return items.map(({ id, x, y, alt } = {}) => {
    requireOk(
      doc.library.some((a) => a.id === id && !a.archived && !a.deleting),
      "Choose an available image.",
    );
    requireOk(
      [x, y].every(
        (n) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 100),
      ),
      "Check image position.",
    );
    requireOk(
      alt === undefined || (typeof alt === "string" && alt.length <= 180),
      "Check the description.",
    );
    return {
      id,
      ...(x === undefined && y === undefined ? {} : { x: x ?? 50, y: y ?? 50 }),
      ...(alt === undefined ? {} : { alt }),
    };
  });
}
export function editMedia(doc, body) {
  const { action, key, id, items } = body;
  const asset = doc.library.find((a) => a.id === id);
  if (["archive", "restore", "delete"].includes(action)) {
    requireOk(
      asset && (!asset.deleting || action === "delete"),
      "Image unavailable.",
    );
    if (action !== "restore")
      requireOk(
        !doc.slots.some((s) =>
          [...s.live, ...(s.draft || [])].some((i) => i.id === id),
        ),
        "Remove this image from live pages and drafts first.",
      );
    if (action === "delete") {
      requireOk(
        !asset.original &&
          asset.archived &&
          asset.publicId?.startsWith("khans-couture/website/uploads/"),
        "Only archived uploads can be deleted.",
      );
      asset.deleting = true;
    } else asset.archived = action === "archive";
    return;
  }
  const slot = doc.slots.find((s) => s.key === key);
  requireOk(slot, "Unknown image position.");
  if (action === "draft") slot.draft = validate(doc, slot, items);
  else if (action === "discard") delete slot.draft;
  else if (action === "publish") {
    requireOk(slot.draft, "Save a draft first.");
    slot.history.unshift({ at: new Date(), items: slot.live });
    slot.live = validate(doc, slot, slot.draft);
    delete slot.draft;
  } else throw new MediaError("Unknown action.");
}
export async function saveMedia(doc) {
  const saved = await Media.findOneAndUpdate(
    { _id: doc._id, revision: doc.revision },
    { $set: { library: doc.library, slots: doc.slots }, $inc: { revision: 1 } },
    { new: true },
  ).lean();
  requireOk(saved, "Media changed in another window. Reload before editing.");
  return saved;
}
export async function addUpload(file, cloud) {
  requireOk(file?.buffer?.length, "Choose a photo.");
  const b = file.buffer;
  requireOk(
    (b[0] === 255 && b[1] === 216 && b[2] === 255) ||
      b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ||
      (b.toString("ascii", 0, 4) === "RIFF" &&
        b.toString("ascii", 8, 12) === "WEBP"),
    "Choose a JPEG, PNG or WebP image.",
  );
  const id = randomUUID();
  const result = await new Promise((resolve, reject) => {
    const stream = cloud.uploader.upload_stream(
      {
        public_id: "khans-couture/website/uploads/" + id,
        overwrite: false,
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      },
      (error, data) => (error ? reject(error) : resolve(data)),
    );
    stream.on("error", reject);
    stream.end(b);
  });
  const entry = {
    id,
    name: file.originalname.slice(0, 120),
    uploadedAt: new Date(),
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
  };
  return Media.findByIdAndUpdate(
    "website",
    { $push: { library: entry }, $inc: { revision: 1 } },
    { new: true },
  ).lean();
}
