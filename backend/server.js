import { productSitemap } from "./services/productSitemap.js";
import {deliver} from "./services/newsletter.js";
import {maintenance,runStockRecovery} from "./services/adminReset.js";
// ⚠️ CRITICAL: Load environment variables FIRST, before any other imports
import dotenv from "dotenv";
dotenv.config();

import { mode, database } from "./services/inventory.js";
import { recoverStockChanges } from "./services/websiteStock.js";
import { openInvoice } from "./services/invoiceDelivery.js";
import {publicEnquiries} from "./routes/atelierRoutes.js";
import {bestsellers} from "./services/bestsellers.js";
import express from "express";
import mongoose from "mongoose";
import { configureAccess } from "./config/production.js";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import Product from "./models/Products.js";
import reviews from "./routes/reviews.js";
import authRoutes from "./routes/authRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import collectionRoutes from "./routes/collectionRoutes.js";
import productRoutes from "./routes/productsRoutes.js";
import SignatureRoutes from "./routes/SignatureRoutes.js";
import discoverRoutes from "./routes/discoverRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import { protect } from "./middleware/authMiddleware.js";
import shopRoutes from "./routes/shopRoutes.js";
import { publicCount } from "./services/customerCount.js";
import {publicBusiness} from "./services/businessSettings.js";
import websiteMedia from "./routes/websiteMedia.js";
import assetsRoutes from "./routes/assetsRoutes.js";
import customOrderRoutes from "./routes/customOrderRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import { getEmailTransporter, verifyEmailTransporter } from "./config/emailConfig.js";
import { backfillVisibleIds } from "./services/idService.js";
import newsletterRoutes from "./routes/newsletterRoutes.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

configureAccess(app, process.env);
app.use(express.json());
app.use("/api",maintenance);
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
}));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Avoid queuing storefront operations in Mongoose while the cluster reconnects.
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path === "/ready" || mongoose.connection.readyState === 1)
    return next();
  res.set("Retry-After", "5").status(503).json({ message: "Service temporarily unavailable. Please try again shortly." });
});
app.use("/api/auth", authRoutes);
app.use("/api/reviews", reviews);
app.use("/api/shop", shopRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/wishlist", wishlistRoutes); 
app.use("/api/collections", collectionRoutes);
app.get("/api/product-sitemap.xml", productSitemap);
app.use("/api/products", productRoutes);
app.use("/api/signatures", SignatureRoutes);
app.use("/api/discover", discoverRoutes);
app.use("/api/orders", orderRoutes);
app.get("/api/business-settings",publicBusiness);
app.get("/api/bestsellers",bestsellers);
app.get("/api/customer-count", publicCount);
app.use("/api/website-media", websiteMedia);
app.use("/api/assets", assetsRoutes);
app.use("/api/custom-orders", customOrderRoutes);
app.post("/api/invoice-download", rateLimit({windowMs:60000,limit:40}), openInvoice);
app.use("/api/enquiries",publicEnquiries);
app.use("/api/admin", adminRoutes);
app.use("/api/newsletter", newsletterRoutes);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api/ready", async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ status: "not-ready" });
  }
  try {
    await mongoose.connection.db.admin().ping();
    if (mode() !== "mongo") {
      await database().query('SELECT 1 FROM "Inventory", "BusinessSettings", "Enquiry" LIMIT 0');
    }
    return res.status(200).json({ status: "ready" });
  } catch {
    return res.status(503).json({ status: "not-ready" });
  }
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error("Request failed", req.method, err.name);
  res.status(status).json({ message: status === 500 ? "Request failed. Please try again." : "Invalid request." });
});

const seedProductsIfEmpty = async () => {
  try {
    if (process.env.ENABLE_DEMO_DATA !== "true") {
      console.log("ℹ️ Demonstration data seeding is disabled.");
      return;
    }
    const totalProducts = await Product.countDocuments();
    if (totalProducts > 0) {
      console.log(`✅ Product collection already contains ${totalProducts} records.`);
      return;
    }

    const seedPath = path.join(__dirname, "khans_couture_products.json");
    const payload = await fs.readFile(seedPath, "utf8");
    const products = JSON.parse(payload);

    if (!Array.isArray(products) || products.length === 0) {
      console.warn("⚠️ No products found in the local seed file.");
      return;
    }

    await Product.insertMany(products, { ordered: false });
    console.log(`✅ Seeded ${products.length} products into the Products collection.`);
  } catch (error) {
    console.error("❌ Product seeding failed:", error.message);
  }
};

const PORT = Number(process.env.PORT || 5000);
const MAX_RETRIES = 5;
let retryCount = 0;

const checkMail = async () => {
  // Verify email configuration on startup
  try {
    const emailTransporter = getEmailTransporter();
    const emailVerified = await verifyEmailTransporter(emailTransporter);
    if (!emailVerified) {
      console.warn("⚠️  WARNING: Email service is not available. Order emails will not be sent.");
    }
  } catch (error) {
    console.error("❌ Email configuration error:", error.message);
    console.warn("⚠️  WARNING: Email service initialization failed. Server will continue, but emails will not work.");
  }

};

const startServer = () => {
  const server = app.listen(PORT, "0.0.0.0", () => {
    retryCount = 0;
    void checkMail();
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      retryCount += 1;

      if (retryCount > MAX_RETRIES) {
        console.error(`❌ Port ${PORT} is still in use after ${MAX_RETRIES} retries. Exiting.`);
        process.exit(1);
      }

      console.log(`Port ${PORT} is in use, retry ${retryCount}/${MAX_RETRIES} in 5 seconds...`);
      server.close(() => {
        setTimeout(() => {
          startServer();
        }, 5000);
      });
      return;
    }

    console.error("❌ Server error:", err);
    process.exit(1);
  });
};

const connectAndStart = async () => {
  try {
    if (!process.env.MONGO_URL) {
      throw new Error("MONGO_URL is not configured");
    }
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured");
    }
    await mongoose.connect(process.env.MONGO_URL, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      waitQueueTimeoutMS: 5000,
    });

    console.log("✅ MongoDB Connected");
    console.log("📦 Database:", mongoose.connection.name);
    await backfillVisibleIds();
    await seedProductsIfEmpty();
    startServer();
    void deliver();setInterval(deliver,60000).unref();
    const syncStock = async () => {
      try { await runStockRecovery(recoverStockChanges); }
      catch (err) { console.error("Website inventory recovery failed", err.name); }
      setTimeout(syncStock, 60000).unref();
    };
    void syncStock();
  } catch (err) {
    console.error("Database startup failed", err.name, err.code);
    process.exit(1);
  }
};

connectAndStart();
