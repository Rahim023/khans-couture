import test from "node:test";
import assert from "node:assert/strict";
import cloudinary from "cloudinary";
import { uploadImageDetails } from "../services/imageUpload.js";

test("Cloudinary adapter handles success, missing configuration and upload failure offline", async (t) => {
  const env = { ...process.env };
  t.mock.method(cloudinary.v2, "config", () => {});
  const keys = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ];
  t.after(() => {
    for (const k of keys) {
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
    }
  });
  const file = { buffer: Buffer.from("fixture") };
  delete process.env.CLOUDINARY_API_KEY;
  await assert.rejects(uploadImageDetails([file]), /not configured/);
  for (const k of keys) process.env[k] = "fixture";
  let offline = false;
  t.mock.method(cloudinary.v2.uploader, "upload_stream", (options, done) => ({
    end(bytes) {
      assert.equal(options.overwrite, false);
      assert.equal(options.folder, "qa");
      assert.deepEqual(bytes, file.buffer);
      if (offline) done(new Error("Upload interrupted"));
      else
        done(null, {
          secure_url: "https://media.test/photo",
          public_id: "qa/photo",
        });
    },
  }));
  assert.deepEqual(await uploadImageDetails([file], "qa"), [
    { url: "https://media.test/photo", publicId: "qa/photo" },
  ]);
  offline = true;
  await assert.rejects(uploadImageDetails([file], "qa"), /Upload interrupted/);
});
