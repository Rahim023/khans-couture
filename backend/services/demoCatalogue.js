import mongoose from "mongoose";
import {
  SUPPORTED_COLLECTIONS,
  deriveLegacyCollections,
  normalizeProduct,
  normalizeImages,
} from "../utils/normalizeProduct.js";

export const demoIds = Object.freeze([
  ...Array.from(
    { length: 67 },
    (_, i) => "prod-khans-" + String(i + 1).padStart(3, "0"),
  ),
  "5f475d2e-3cb9-42aa-9ca0-5e73bdc6c2cd",
  "1072cbef-0472-4532-b91e-03298c05863e",
]);
export const batch = "kc-v2-preview-69";
export function development(
  name = mongoose.connection.name,
  env = process.env,
) {
  return (
    name === "KhansCouture_dev" &&
    env.NODE_ENV === "development" &&
    ["setup", "mongo"].includes(env.KC_INVENTORY_MODE || "mongo")
  );
}
export function showDemos(name = mongoose.connection.name, env = process.env) {
  return development(name, env) && env.KC_SHOW_DEMOS === "true";
}
export function visibility() {
  const real = { isDemo: { $ne: true }, _id: { $nin: demoIds } };
  return showDemos()
    ? {
        $or: [
          { isDemo: { $ne: true } },
          { isDemo: true, demoBatch: batch, _id: { $in: demoIds } },
        ],
      }
    : real;
}

const samples = {
  bridals: ["bridal", "BR"],
  "ready-to-wear": ["ready", "RTW"],
  unstitched: ["unstitched", "US"],
  "luxury-pret": ["pret", "LP"],
};

function classify(p, index) {
  const explicit = [
    p.collection,
    ...(Array.isArray(p.collections) ? p.collections : []),
  ].filter((c) => SUPPORTED_COLLECTIONS.includes(c));
  if (explicit.length)
    return { collections: [...new Set(explicit)], basis: "existing" };
  const text = [
    p.title,
    p.name,
    p.category,
    p.style,
    p.stitchingType,
    p.section,
  ]
    .join(" ")
    .toLowerCase();
  const choices = [];
  if (/unstitched|un-stitched|dress material/.test(text))
    choices.push("unstitched");
  if (/bridal|lehenga|wedding/.test(text)) choices.push("bridals");
  if (/luxury|prêt|pret\b|signature|party wear/.test(text))
    choices.push("luxury-pret");
  if (/kurti|kurta|co-ord|ready.to.wear|anarkali/.test(text))
    choices.push("ready-to-wear");
  const flags = deriveLegacyCollections(p);
  const match = [...new Set([...choices, ...flags])];
  if (!match.length)
    return {
      collections: [SUPPORTED_COLLECTIONS[index % 4]],
      basis: "sample assignment",
    };
  return {
    collections: match,
    basis:
      match.length > 1
        ? "multiple clues"
        : choices.length
          ? "title/category"
          : "legacy flag",
  };
}

export function plan(p) {
  const index = demoIds.indexOf(p._id);
  if (index < 0) throw Error("Unapproved ID");
  if (p.demoBatch === batch && p.isDemo === true) return null;
  if (String(p.productCode || "").trim())
    throw Error("New product code found since audit: " + p._id);
  if (
    p.demoBatch ||
    Number(p.schemaVersion) > 2 ||
    p.status === "archived" ||
    p.status === "draft" ||
    p.salesChannels?.online === false
  )
    throw Error("Record changed or no longer online: " + p._id);
  if (
    !Number.isFinite(p.price) ||
    p.price < 0 ||
    !Number.isSafeInteger(p.stock) ||
    p.stock < 0
  )
    throw Error("Check price and stock: " + p._id);
  const { collections, basis } = classify(p, index);
  const first = collections[0],
    [image, code] = samples[first];
  const normal = normalizeProduct(p);
  const title = normal.title || "Sample " + (index + 1);
  const productCode = "DEMO-" + code + "-" + String(index + 1).padStart(3, "0");
  const images = (Array.isArray(p.images) ? p.images : []).flatMap((entry) =>
    entry ? normalizeImages({ images: [entry] }) : [],
  );
  if (!images.length) images.push(...normalizeImages({ ...p, images: [] }));
  const placeholder = !images.length;
  if (placeholder)
    images.push({
      type: "other",
      url: "/kc/" + image + ".webp",
      alt: "Demo illustration",
      publicId: "",
    });
  const primary = Math.max(
    0,
    images.findIndex((i) => i.isPrimary),
  );
  const sized = first !== "unstitched";
  const set = {
    isDemo: true,
    demoBatch: batch,
    schemaVersion: 2,
    status: "published",
    title,
    category: normal.category || first,
    collections,
    productCode,
    img: images[primary].url,
    images: images.map((item, i) => ({
      ...item,
      isPrimary: i === primary,
      displayOrder: i,
      alt: item.alt || title,
    })),
    sizes: normal.sizes.length ? normal.sizes : sized ? ["S", "M", "L"] : [],
    colours: normal.colours.length
      ? normal.colours
      : [["Ivory", "Wine", "Sage"][index % 3]],
    stitchingType: [
      "stitched",
      "unstitched",
      "semi-stitched",
      "not-applicable",
    ].includes(p.stitchingType)
      ? p.stitchingType
      : sized
        ? "stitched"
        : "unstitched",
    merchandising: {
      ...normal.merchandising,
      isBestseller: !!p.merchandising?.isBestseller || index % 6 === 0,
      isNewArrival: !!p.merchandising?.isNewArrival || index < 8,
    },
    salesChannels: { ...p.salesChannels, online: true, showroom: false },
    occasion: normal.occasion,
  };
  if (normal.fabric) set.fabric = normal.fabric;
  if (normal.embroidery) set.embroidery = normal.embroidery;
  if (index % 5 === 0 && !set.embroidery?.type)
    set.embroidery = { ...set.embroidery, type: "Hand embroidery" };
  return { set, basis, placeholder };
}

// The allowlist is limited to this development catalogue. Never infer demo
// membership from a prefix, since future products may have similar IDs.
export function previewItem(id) {
  return demoIds.includes(String(id));
}
export function visibleSavedItems(items) {
  if (showDemos()) return items;
  return items.filter((item) => !previewItem(item.productId || item.id));
}
