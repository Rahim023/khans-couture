import { invalidatePublicReads } from "../services/publicReadCache.js";
import {resetRoutes} from "../services/adminReset.js";
import {recordOrderCost} from "../services/orderCosts.js";
import { restoreProduct } from "../services/productArchive.js";
import {adminBusiness} from "../services/businessSettings.js";
import {businessReport} from "../services/businessReport.js";
import {atelierAdmin} from "./atelierRoutes.js";
import pos from "./posRoutes.js";
import {configure} from "../services/catalogueSettings.js";
import {receivePhoto,saveEntry,saveJsonEntry,previewCodes} from "../controllers/intake.js";
import {inventory, bulkInventory} from "../controllers/inventoryController.js";
import express from "express";
import multer from "multer";
import protect, { requireAdmin } from "../middleware/authMiddleware.js";
import {
  getAdminOverview,
  getAdminOrders,
  getAdminProducts,
  getAdminCustomOrders,
  getAdminUsers,
  updateAdminUserRole,
  deleteAdminUser,
  createAdminProduct,
  updateAdminProduct,
  bulkEditAdminProducts,
  deleteAdminProduct,
  updateAdminOrder,
  updateAdminCustomOrder,
  createAdminOrder,
  exportNewOrdersToWorkbook,
} from "../controllers/adminController.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const productUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype?.startsWith("image/")) return callback(new Error("Only image files are allowed"));
    callback(null, true);
  },
});

router.use(protect, requireAdmin);
router.use((req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.once("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) invalidatePublicReads();
    });
  }
  next();
});
resetRoutes(router);
router.route("/business-settings").get(adminBusiness).put(adminBusiness);
router.get("/business-report",businessReport);
router.put("/orders/:id/cost",recordOrderCost);
router.use("/atelier",atelierAdmin);
router.use("/pos",pos);
router.route("/product-settings").get(configure).put(configure);
router.get("/intake/preview",previewCodes);
router.post("/intake/photo",productUpload.single("image"),receivePhoto);
router.post("/intake",saveEntry);
router.post("/intake/json",saveJsonEntry);
router.get("/inventory",inventory);
router.get("/inventory/:id",inventory);
router.post("/inventory/bulk-movement",bulkInventory);
router.post("/inventory/:id",inventory);
router.get("/overview", getAdminOverview);
router.get("/orders", getAdminOrders);
router.get("/products", getAdminProducts);
router.get("/custom-orders", getAdminCustomOrders);
router.get("/users", getAdminUsers);
router.put("/users/:id/role", updateAdminUserRole);
router.delete("/users/:id", deleteAdminUser);
router.post("/products/bulk-edit", bulkEditAdminProducts);
router.post("/products", productUpload.single("image"), createAdminProduct);
router.put("/products/:id", productUpload.single("image"), updateAdminProduct);
router.delete("/products/:id", deleteAdminProduct);
router.post("/products/:id/restore", restoreProduct);
router.post("/orders", createAdminOrder);
router.put("/orders/:id", updateAdminOrder);
router.put("/custom-orders/:id", updateAdminCustomOrder);
router.post("/orders/export-excel", upload.single("workbook"), exportNewOrdersToWorkbook);

export default router;
