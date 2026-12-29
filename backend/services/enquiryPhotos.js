import multer from "multer";
import { tmpdir } from "node:os";
import { readFile, unlink } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import cloudinary from "cloudinary";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { database } from "./inventory.js";
import { SaleError } from "./pos.js";

const parse = multer({
  dest: tmpdir(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 10,
    fields: 1,
    fieldSize: 100000,
  },
}).fields([
  { name: "design", maxCount: 5 },
  { name: "colour", maxCount: 5 },
]);
export function parseReferences(req, res, next) {
  if (!req.is("multipart/form-data")) return next();
  parse(req, res, (err) => {
    if (err)
      return res
        .status(400)
        .json({
          message:
            "Choose up to five JPG, PNG or WebP files per section, 5 MB each.",
        });
    const files = [...(req.files.design || []), ...(req.files.colour || [])];
    const cleanup = () =>
      Promise.allSettled(files.map((file) => unlink(file.path)));
    res.once("close", cleanup);
    try {
      req.body = JSON.parse(req.body.payload);
      if (!files.length || files.length !== req.body.photoCount) throw Error();
      req.references = files;
      next();
    } catch {
      res
        .status(400)
        .json({ message: "Check the selected references and try again." });
    }
  });
}

function cloud() {
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (!cloud_name || !api_key || !api_secret)
    throw new SaleError("Photo storage unavailable. Please try again later.");
  cloudinary.v2.config({ cloud_name, api_key, api_secret });
  return cloudinary.v2;
}
export async function referenceBatch(files) {
  const hash = createHash("sha256");
  for (const f of files) {
    const b = await readFile(f.path);
    const valid =
      b.subarray(0, 3).toString("hex") === "ffd8ff" ||
      b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ||
      (b.toString("ascii", 0, 4) === "RIFF" &&
        b.toString("ascii", 8, 12) === "WEBP");
    if (!valid) throw new SaleError("Choose valid JPG, PNG or WebP photos.");
    hash.update(f.fieldname + ":" + f.size + ":").update(b);
  }
  const ids = [];
  const batch = {
    digest: hash.digest("hex"),
    async upload() {
      const uploader = cloud().uploader;
      const photos = [];
      // Bound concurrency even for ten full-size uploads.
      for (let i = 0; i < files.length; i += 2) {
        const results = await Promise.allSettled(
          files.slice(i, i + 2).map(async (file) => {
            const id = "kc-enquiries/" + randomUUID();
            const asset = await uploader.upload(file.path, {
              public_id: id,
              type: "authenticated",
              resource_type: "image",
              overwrite: false,
              allowed_formats: ["jpeg", "jpg", "png", "webp"],
              timeout: 30000,
            });
            ids.push(id);
            if (asset.public_id !== id || asset.type !== "authenticated")
              throw Error();
            return { id, group: file.fieldname, at: new Date().toISOString() };
          }),
        );
        if (results.some((r) => r.status === "rejected"))
          throw new SaleError(
            "We couldn’t save every photo. Your selection is still here. Please try again.",
          );
        photos.push(...results.map((r) => r.value));
      }
      return photos;
    },
    async discard() {
      await Promise.allSettled(
        ids.map((id) =>
          cloud().uploader.destroy(id, {
            type: "authenticated",
            resource_type: "image",
          }),
        ),
      );
    },
  };
  return batch;
}

export async function readReference(req, res, admin = false) {
  res.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  try {
    const { reference, index } = req.params;
    if (!/^\d$/.test(index)) return res.sendStatus(404);

    const {
      rows: [row],
    } = await database().query(
      `SELECT e.work->'photos' AS photos FROM "Enquiry" e
       LEFT JOIN "Customer" c ON c.id=e."customerId"
       WHERE e.reference=$1 AND ($2::boolean OR c."mongoUserId"=$3 OR e.work->>'storefrontAdminId'=$3)`,
      [reference, admin, String(req.user._id)],
    );
    const photo = row?.photos?.[Number(index)];
    if (!photo || !/^kc-enquiries\/[a-f0-9-]{36}$/.test(photo.id))
      return res.sendStatus(404);
    const url = cloud().url(photo.id, {
      type: "authenticated",
      sign_url: true,
      secure: true,
      format: "jpg",
      crop: "limit",
      width: req.query.thumb === "1" ? 360 : 3200,
      quality: "auto:good",
    });
    const result = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (
      !result.ok ||
      !result.headers.get("content-type")?.startsWith("image/jpeg")
    )
      throw Error();
    res.type("jpg");
    await pipeline(Readable.fromWeb(result.body), res);
  } catch {
    if (!res.headersSent) res.sendStatus(503);
    else res.destroy();
  }
}
