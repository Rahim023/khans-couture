import { settingsCache } from "../services/publicReadCache.js";
import express from "express";
import multer from "multer";
import cloudinary from "cloudinary";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";
import {
  readMedia,
  published,
  editMedia,
  saveMedia,
  MediaError,
  addUpload,
  Media,
} from "../services/websiteMedia.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 8 * 1024 * 1024, fields: 0 },
});
function cloud() {
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (!cloud_name || !api_key || !api_secret)
    throw new MediaError("Configure Cloudinary on the backend first.");
  cloudinary.v2.config({ cloud_name, api_key, api_secret });
  return cloudinary.v2;
}
const run = (fn) => async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json(await fn(req));
  } catch (e) {
    next(e);
  }
};
router.get(
  "/",
  run(() => settingsCache.get("website-media", async () => published(await readMedia()))),
);
router.use(protect, requireAdmin);
router.use((req, res, next) => {
  if (req.method !== "GET") res.once("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) settingsCache.clear();
  });
  next();
});
router.get(
  "/library",
  run(() => readMedia()),
);
router.post(
  "/upload",
  upload.single("photo"),
  run(async (req) => {
    await readMedia();
    return addUpload(req.file, cloud());
  }),
);
router.put(
  "/library",
  run(async (req) => {
    const doc = await readMedia();
    if (req.body?.revision !== doc.revision)
      throw new MediaError("Media changed. Reload before editing.");
    editMedia(doc, req.body);
    const saved = await saveMedia(doc);
    if (req.body.action !== "delete") return saved;
    const a = saved.library.find((entry) => entry.id === req.body.id);
    const result = await cloud().uploader.destroy(a.publicId, {
      invalidate: true,
    });
    if (!["ok", "not found"].includes(result.result))
      throw new MediaError("Deletion incomplete. Reload and retry.");
    return Media.findByIdAndUpdate(
      "website",
      { $pull: { library: { id: a.id } }, $inc: { revision: 1 } },
      { new: true },
    ).lean();
  }),
);
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError)
    return res.status(400).json({ message: "Choose one photo up to 8 MB." });
  if (err instanceof MediaError || err instanceof TypeError)
    return res
      .status(409)
      .json({
        message:
          err instanceof MediaError ? err.message : "Check the image details.",
      });
  console.error("Website media operation failed", err.name, err.code);
  res
    .status(503)
    .json({
      message: "Media service unavailable. Reload and check before retrying.",
    });
});
export default router;
