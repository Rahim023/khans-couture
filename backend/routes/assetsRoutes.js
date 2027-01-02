import { settingsCache } from "../services/publicReadCache.js";
import express from "express";
import { getAssets, upsertAssets } from "../controllers/assetsController.js";
import Asset from "../models/Assets.js";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
const initial = {
  text: "Custom stitching available    ✦    Visit our Nawanshahr showroom",
  visible: true,
};

router.get("/", getAssets);
router.post("/", protect, requireAdmin, upsertAssets);

router.get("/announcement", async (_req, res) => {
  try {
    const announcement = await settingsCache.get("announcement", async () => {
      const asset = await Asset.findOne(
        { name: "default" }, "announcement",
      ).lean();
      return asset?.announcement?.text ? asset.announcement : initial;
    });
    res.set("Cache-Control", "no-store");
    res.json(announcement);
  } catch {
    res.status(500).json({ message: "Could not load the announcement." });
  }
});

router.put("/announcement", protect, requireAdmin, async (req, res) => {
  const { text, visible } = req.body || {};
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.trim().length > 120 ||
    typeof visible !== "boolean" ||
    /[\r\n]/.test(text)
  ) {
    return res
      .status(400)
      .json({
        message: "Use one line of 1–120 characters and a visibility setting.",
      });
  }
  const announcement = { text: text.trim(), visible };
  try {
    await Asset.findOneAndUpdate(
      { name: "default" },
      { $set: { announcement } },
      { upsert: true, runValidators: true },
    );
    settingsCache.clear();
    res.json(announcement);
  } catch {
    res.status(500).json({ message: "Could not save the announcement." });
  }
});

export default router;
