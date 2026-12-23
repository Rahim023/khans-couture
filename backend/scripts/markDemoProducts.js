import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Product from "../models/Products.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, "..", "config", "demoProductIds.json");
const apply = process.argv.includes("--apply");

const main = async () => {
  mongoose.set("autoIndex", false);
  mongoose.set("autoCreate", false);
  await mongoose.connect(process.env.MONGO_URL);

  if (mongoose.connection.name !== "KhansCouture_dev") {
    throw new Error("Demo product marking is restricted to KhansCouture_dev.");
  }

  const ids = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new Error("The reviewed demo ID manifest is empty.");
  }

  const products = await Product.find({ _id: { $in: ids } }).lean();
  console.log(JSON.stringify({
    mode: apply ? "APPLY" : "DRY-RUN",
    database: mongoose.connection.name,
    manifestCount: ids.length,
    matchingRecords: products.length,
    missingIds: ids.filter((id) => !products.some((product) => String(product._id) === String(id))),
  }, null, 2));

  if (apply) {
    await Product.updateMany(
      { _id: { $in: ids } },
      { $set: { isDemo: true } }
    );
  }
};

main()
  .catch((error) => {
    console.error(`Demo marking aborted: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
