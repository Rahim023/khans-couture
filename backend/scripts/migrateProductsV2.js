import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Product from "../models/Products.js";
import { deriveLegacyCollections, SUPPORTED_COLLECTIONS } from "../utils/normalizeProduct.js";

const DEV_DATABASE = "KhansCouture_dev";
const SCRIPT_NAME = path.basename(fileURLToPath(import.meta.url));

export const getApplyMode = (args = process.argv.slice(2)) =>
  args.includes("--apply") && !args.includes("--dry-run");

export const assertSafeDatabase = (connectionName) => {
  if (connectionName !== DEV_DATABASE) {
    throw new Error(`Refusing to write: connected database "${connectionName}" is not ${DEV_DATABASE}.`);
  }
};

const hasOwn = (value, key) => value != null && Object.prototype.hasOwnProperty.call(value, key);

const validPrice = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const validStock = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;

export const buildMigrationPlan = (product) => {
  const update = {};
  const changes = [];
  const manualReview = [];

  if (Number(product.schemaVersion) >= 2) {
    return { update, changes, manualReview };
  }

  if (!hasOwn(product, "images") || !Array.isArray(product.images) || product.images.length === 0) {
    if (typeof product.img === "string" && product.img.trim()) {
      update.images = [{
        url: product.img.trim(),
        publicId: "",
        type: "other",
        alt: typeof product.title === "string" ? product.title : "",
        isPrimary: true,
        displayOrder: 0,
      }];
      changes.push("Convert legacy img into a primary image record");
    } else {
      manualReview.push("missing image");
    }
  }

  if (!hasOwn(product, "collections") || product.collections === undefined) {
    const collections = deriveLegacyCollections(product);
    if (collections.length > 0) {
      update.collections = collections;
      changes.push(`Set collections to ${collections.join(", ")}`);
    } else if (!product.collection || !SUPPORTED_COLLECTIONS.includes(String(product.collection).toLowerCase())) {
      manualReview.push("collection classification not determinable");
    }
  } else if (Array.isArray(product.collections) && product.collections.length === 0) {
    manualReview.push("explicitly empty collections retained for manual review");
  }

  if (!hasOwn(product, "merchandising") && typeof product.trending === "boolean") {
    update.merchandising = { isFeatured: product.trending };
    changes.push(`Map trending=${product.trending} to merchandising.isFeatured`);
  } else if (product.merchandising && typeof product.merchandising === "object"
    && !hasOwn(product.merchandising, "isFeatured") && typeof product.trending === "boolean") {
    update.merchandising = { ...product.merchandising, isFeatured: product.trending };
    changes.push(`Fill absent merchandising.isFeatured from trending`);
  }

  if (!validPrice(product.price)) manualReview.push("invalid price");
  if (!validStock(product.stock)) manualReview.push("invalid stock");

  const conflictingFlags = [
    product.Wedding || product.weddingSection,
    product.kurti || product.Kurti,
    product.Signature || product.signatureSection,
  ].filter(Boolean).length;
  if (conflictingFlags > 1) manualReview.push("conflicting legacy classifications");

  if (!cleanCategory(product.category)) manualReview.push("missing or uncertain category");

  if (Number(product.schemaVersion) !== 2) {
    update.schemaVersion = 2;
    changes.push("Set schemaVersion to 2");
  }

  return { update, changes, manualReview };
};

const cleanCategory = (value) => typeof value === "string" && value.trim().length > 0;

export const buildBeforeAfterExample = (product, plan) => ({
  before: {
    _id: product._id,
    img: product.img,
    title: product.title,
    category: product.category,
    price: product.price,
    stock: product.stock,
    trending: product.trending,
  },
  after: {
    ...plan.update,
    price: product.price,
    stock: product.stock,
  },
});

const main = async () => {
  const apply = getApplyMode();
  mongoose.set("autoIndex", false);
  mongoose.set("autoCreate", false);

  try {
    await mongoose.connect(process.env.MONGO_URL, {
      serverSelectionTimeoutMS: 10000,
    });

    const databaseName = mongoose.connection.name;
    if (apply) assertSafeDatabase(databaseName);

    const products = await Product.find().lean();
    const report = {
      totalProductsScanned: products.length,
      productsEligibleForMigration: 0,
      productsAlreadyMigrated: 0,
      productsRequiringManualReview: 0,
      productsWithMissingImages: 0,
      productsWithInvalidPrices: 0,
      productsWithInvalidStock: 0,
      productsWithConflictingClassifications: 0,
      expectedChanges: [],
      errorsEncountered: [],
      manualReviewDetails: [],
      beforeAfterExamples: [],
    };

    for (const product of products) {
      if (Number(product.schemaVersion) >= 2) {
        report.productsAlreadyMigrated += 1;
        continue;
      }

      report.productsEligibleForMigration += 1;
      const plan = buildMigrationPlan(product);
      if (plan.manualReview.length > 0) report.productsRequiringManualReview += 1;
      if (plan.manualReview.length > 0) {
        report.manualReviewDetails.push({
          productId: String(product._id),
          reasons: plan.manualReview,
        });
      }
      if (plan.manualReview.includes("missing image")) report.productsWithMissingImages += 1;
      if (plan.manualReview.includes("invalid price")) report.productsWithInvalidPrices += 1;
      if (plan.manualReview.includes("invalid stock")) report.productsWithInvalidStock += 1;
      if (plan.manualReview.includes("conflicting legacy classifications")) report.productsWithConflictingClassifications += 1;

      report.expectedChanges.push(...plan.changes.map((change) => ({
        productId: String(product._id),
        change,
      })));
      if (report.beforeAfterExamples.length < 3) {
        report.beforeAfterExamples.push(buildBeforeAfterExample(product, plan));
      }

      if (apply && Object.keys(plan.update).length > 0) {
        try {
          await Product.updateOne({ _id: product._id, schemaVersion: { $ne: 2 } }, { $set: plan.update });
        } catch (error) {
          report.errorsEncountered.push({
            productId: String(product._id),
            error: error.message,
          });
        }
      }
    }

    console.log(JSON.stringify({
      mode: apply ? "APPLY" : "DRY-RUN",
      database: databaseName,
      ...report,
    }, null, 2));

  } catch (error) {
    console.error(`Migration aborted: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

const directExecution = process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (directExecution) {
  console.log(`Use "${SCRIPT_NAME} --dry-run" or "${SCRIPT_NAME} --apply".`);
  await main();
}
