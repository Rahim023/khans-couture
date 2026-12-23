export const SUPPORTED_COLLECTIONS = ["bridals", "ready-to-wear", "unstitched", "luxury-pret"];
export const SUPPORTED_STITCHING_TYPES = ["stitched", "unstitched", "semi-stitched", "made-to-order"];
export const SUPPORTED_IMAGE_TYPES = ["front", "back", "neckline", "sleeve", "border", "embroidery", "dupatta", "bottom", "fabric", "other"];
export const SUPPORTED_STATUSES = ["draft", "published", "archived"];

const hasOwn = (value, key) => value != null && Object.prototype.hasOwnProperty.call(value, key);

const cleanString = (value) => {
  if (value === undefined || value === null) return "";
  const text = String(value).trim();
  return text;
};

export const normalizeSection = (value) => {
  if (!value) return "discover";
  const trimmed = cleanString(value).toLowerCase();
  if (["kurti", "kurti collection", "kurtis"].includes(trimmed)) return "kurti";
  if (["wedding", "bridal", "wedding collection"].includes(trimmed)) return "wedding";
  if (["signature", "signature series"].includes(trimmed)) return "signature";
  if (["discover", "curated", "discover collection"].includes(trimmed)) return "discover";
  return trimmed;
};

export const deriveLegacyCollections = (product) => {
  const collections = [];
  if (product?.Wedding || product?.weddingSection) {
    collections.push("bridals");
  }
  if (product?.kurti || product?.Kurti) {
    collections.push("ready-to-wear");
  }
  if (product?.Signature || product?.signatureSection) {
    collections.push("luxury-pret");
  }
  return [...new Set(collections)];
};

export const getLegacyCollections = (product) => {
  if (hasOwn(product, "collections")) {
    if (Array.isArray(product.collections)) {
      return product.collections.filter((entry) =>
        SUPPORTED_COLLECTIONS.includes(cleanString(entry).toLowerCase())
      ).map((entry) => cleanString(entry).toLowerCase());
    }
  }
  return deriveLegacyCollections(product);
};

export const normalizeImages = (product) => {
  if (Array.isArray(product?.images) && product.images.length > 0) {
    const objects = product.images.filter((entry) => typeof entry === "object" && entry !== null);
    if (objects.length > 0) {
      return objects.map((entry, index) => ({
        url: cleanString(entry.url),
        publicId: cleanString(entry.publicId),
        type: SUPPORTED_IMAGE_TYPES.includes(cleanString(entry.type).toLowerCase())
          ? cleanString(entry.type).toLowerCase()
          : "other",
        alt: cleanString(entry.alt),
        isPrimary: entry.isPrimary === true,
        displayOrder: Number.isFinite(Number(entry.displayOrder)) ? Number(entry.displayOrder) : index,
      })).filter((entry) => entry.url);
    }

    const strings = product.images.map((entry) => cleanString(entry)).filter(Boolean);
    if (strings.length > 0) {
      return strings.map((url, index) => ({
        url,
        publicId: "",
        type: "other",
        alt: cleanString(product.title),
        isPrimary: index === 0,
        displayOrder: index,
      }));
    }
  }

  if (cleanString(product?.img)) {
    return [{
      url: cleanString(product.img),
      publicId: "",
      type: "other",
      alt: cleanString(product.title),
      isPrimary: true,
      displayOrder: 0,
    }];
  }

  if (cleanString(product?.image)) {
    return [{
      url: cleanString(product.image),
      publicId: "",
      type: "other",
      alt: cleanString(product.title),
      isPrimary: true,
      displayOrder: 0,
    }];
  }

  return [];
};

export const getPrimaryImage = (product) => {
  const images = normalizeImages(product);
  if (images.length === 0) return "";
  const primary = images.find((entry) => entry.isPrimary) || images[0];
  return primary.url;
};

export const normalizeProduct = (product) => {
  if (!product) return product;
  const productId = product._id?.toString ? product._id.toString() : cleanString(product.id);
  const collections = getLegacyCollections(product);
  const images = normalizeImages(product);
  const title = cleanString(product.title) || cleanString(product.name) || cleanString(product.productName);
  const category = cleanString(product.category) || cleanString(product.section) || "";
  const identifier = cleanString(product.productCode) || productId || cleanString(product.sku) || cleanString(product.code);

  let featured = false;
  if (hasOwn(product?.merchandising || {}, "isFeatured")) {
    featured = product.merchandising.isFeatured === true;
  } else if (hasOwn(product, "trending")) {
    featured = product.trending === true;
  }

  const status = SUPPORTED_STATUSES.includes(cleanString(product.status).toLowerCase())
    ? cleanString(product.status).toLowerCase()
    : "published";

  return {
    ...product,
    id: productId || identifier,
    _id: productId || product._id,
    productCode: cleanString(product.productCode) || identifier,
    title,
    name: title,
    slug: cleanString(product.slug),
    description: cleanString(product.description),
    brand: cleanString(product.brand),
    category,
    collections,
    fabric: product.fabric && typeof product.fabric === "object"
      ? product.fabric
      : cleanString(product.fabric)
        ? { top: cleanString(product.fabric) }
        : undefined,
    embroidery: product.embroidery && typeof product.embroidery === "object"
      ? product.embroidery
      : cleanString(product.embroideryDetails)
        ? { description: cleanString(product.embroideryDetails) }
        : undefined,
    occasion: Array.isArray(product.occasion)
      ? product.occasion
      : cleanString(product.occasion)
        ? [cleanString(product.occasion)]
        : [],
    includedPieces: Array.isArray(product.includedPieces) ? product.includedPieces : [],
    careInstructions: Array.isArray(product.careInstructions)
      ? product.careInstructions
      : cleanString(product.care)
        ? [cleanString(product.care)]
        : [],
    sizes: Array.isArray(product.sizes) ? product.sizes : [],
    colours: Array.isArray(product.colours) ? product.colours : (Array.isArray(product.colors) ? product.colors : []),
    images,
    customization: product.customization && typeof product.customization === "object" ? product.customization : undefined,
    madeToOrder: product.madeToOrder && typeof product.madeToOrder === "object" ? product.madeToOrder : undefined,
    merchandising: {
      ...(product.merchandising && typeof product.merchandising === "object" ? product.merchandising : {}),
      isFeatured: featured,
    },
    status,
    seo: product.seo && typeof product.seo === "object" ? product.seo : undefined,
    img: getPrimaryImage(product),
    price: product.price,
    stock: product.stock,
  };
};

export const normalizeSignature = (signature) => {
  if (!signature) return signature;
  const productId = signature._id?.toString ? signature._id.toString() : cleanString(signature.id);
  const normalized = normalizeProduct({
    ...signature,
    title: signature.title,
    img: Array.isArray(signature.images) ? signature.images[0] : signature.img,
    images: Array.isArray(signature.images) && signature.images.length
      ? signature.images
      : normalizeImages(signature),
    trending: signature.trending,
    collections: Array.isArray(signature.collections) ? signature.collections : ["luxury-pret"],
  });

  return {
    ...signature,
    ...normalized,
    id: productId,
    _id: signature._id,
    productId,
    productCode: cleanString(signature.productCode) || cleanString(signature.sku) || cleanString(signature.code),
    sizes: Array.isArray(signature.sizes) ? signature.sizes : [],
    colours: Array.isArray(signature.colours) ? signature.colours : (Array.isArray(signature.colors) ? signature.colors : []),
    colors: Array.isArray(signature.colors) ? signature.colors : (Array.isArray(signature.colours) ? signature.colours : []),
    images: Array.isArray(signature.images) ? signature.images : [],
    imageDetails: normalized.images,
  };
};
