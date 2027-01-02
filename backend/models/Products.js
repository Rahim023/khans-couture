import mongoose from "mongoose";

const fabricSchema = new mongoose.Schema({
  top: String,
  bottom: String,
  dupatta: String,
  lining: String,
  dyeable: Boolean,
}, { _id: false });

const embroiderySchema = new mongoose.Schema({
  enabled: Boolean,
  type: String,
  techniques: [String],
  colour: String,
  description: String,
}, { _id: false });

const imageSchema = new mongoose.Schema({
  url: String,
  publicId: String,
  type: { type: String, enum: ["front", "back", "neckline", "sleeve", "border", "embroidery", "dupatta", "bottom", "fabric", "other"] },
  alt: String,
  isPrimary: Boolean,
  displayOrder: Number,
}, { _id: false });

const customizationSchema = new mongoose.Schema({
  available: Boolean,
  colourCustomizable: Boolean,
  sizeCustomizable: Boolean,
  embroideryCustomizable: Boolean,
}, { _id: false });

const madeToOrderSchema = new mongoose.Schema({
  available: Boolean,
  estimatedDays: Number,
}, { _id: false });

const merchandisingSchema = new mongoose.Schema({
  isFeatured: Boolean,
  isBestseller: Boolean,
  isNewArrival: Boolean,
}, { _id: false });

const seoSchema = new mongoose.Schema({
  metaTitle: String,
  metaDescription: String,
}, { _id: false });

const productSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // UUID compatibility
  title: { type: String, required: true },
  productCode: { type: String },
  slug: { type: String },
  description: { type: String, default: "" },
  brand: { type: String, default: "" },
  category: { type: String, required: true },
  collections: [{ type: String, enum: ["bridals", "ready-to-wear", "unstitched", "luxury-pret"] }],
  style: String,
  stitchingType: { type: String, enum: ["stitched", "unstitched", "semi-stitched", "not-applicable"] },
  fulfillmentType: { type: String, enum: ["in-stock", "made-to-order", "both"] },
  unstitchedType: {type:String, enum:["suit","fabric","dupatta"]},
  sellingUnit: { type: String, enum: ["piece", "set", "metre"] },
  pricingType: { type: String, enum: ["fixed", "starting-from", "quotation"] },
  salesChannels: {
    online: { type: Boolean, default: true },
    showroom: { type: Boolean, default: true },
  },
  fabric: fabricSchema,
  embroidery: embroiderySchema,
  occasion: [String],
  includedPieces: [String],
  careInstructions: [String],
  sizes: [String],
  colours: [String],
  images: [imageSchema],
  customization: customizationSchema,
  madeToOrder: madeToOrderSchema,
  merchandising: merchandisingSchema,
  status: { type: String, enum: ["draft", "published", "archived"] },
  isDemo: { type: Boolean, default: false },
  demoBatch: String,
  seo: seoSchema,
  schemaVersion: { type: Number, min: 1 },
  img: { type: String, default: "" },
  price: { type: Number, required: true, min: 0 },
  lowStockThreshold: {type:Number,min:0},
  stock: { type: Number, default: 0, min: 0 },
  rating: { type: Number, default: 0 },
  trending: { type: Boolean, default: false },

  // New normalized section taxonomy used by the storefront
  section: {
    type: String,
    enum: ["kurti", "wedding", "signature", "discover"],
    default: "discover",
  },
  sections: {
    type: [String],
    default: [],
  },

  // Legacy boolean flags retained for older frontend code and imports
  Men: { type: Boolean, default: false },
  Women: { type: Boolean, default: false },
  Wedding: { type: Boolean, default: false },
  Signature: { type: Boolean, default: false },
  Discover: { type: Boolean, default: false },
  Western: { type: Boolean, default: false },
  Indian: { type: Boolean, default: false },
  kurti: { type: Boolean, default: false },
  weddingSection: { type: Boolean, default: false },
  signatureSection: { type: Boolean, default: false },
  discoverSection: { type: Boolean, default: false },
}, { timestamps: true }); // createdAt & updatedAt

// Match browse sorting and collection lookups without expensive blocking sorts.
productSchema.index({ createdAt: -1, _id: -1 });
productSchema.index({ collections: 1, createdAt: -1, _id: -1 });
productSchema.index({ price: 1, _id: 1 });
productSchema.index({ "merchandising.isFeatured": -1, trending: -1, _id: 1 });

export default mongoose.model("Product", productSchema, "Products");
