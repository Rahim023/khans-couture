import assert from "node:assert/strict";
import test from "node:test";
import {
  initialMedia,
  editMedia,
  published,
  addUpload,
} from "../services/websiteMedia.js";

test("Every website position references a reusable original with cloud and local copies", () => {
  const doc = initialMedia(),
    map = published(doc);
  assert.equal(doc.library.length, 20);
  for (const a of doc.library) {
    assert.match(
      a.url,
      /^https:\/\/res\.cloudinary\.com\/divypkla0\/image\/upload\//,
    );
    assert.ok(
      doc.slots.some((s) => s.live.some((i) => i.id === a.id)),
      a.id,
    );
  }
  assert.equal(new Set(doc.slots.map((s) => s.key)).size, doc.slots.length);
  assert.equal(map.hero[0].local, "/kc/hero.webp");
  assert.equal(map.gallery.length, 6);
  assert.ok(
    Object.values(map)
      .flat()
      .every((i) => i.url && i.local),
  );
});
test("Shared photos stay independent. Drafts and prior versions are private.", () => {
  const doc = initialMedia();
  const apply = (action, items) =>
    editMedia(doc, { action, key: "storyCover", items });
  const original = published(doc);
  apply("draft", [{ id: "hero", x: 25, y: 60, alt: "Cover" }]);
  assert.deepEqual(published(doc), original);
  apply("publish");
  const slot = doc.slots.find((s) => s.key === "storyCover");
  assert.equal(slot.history[0].items[0].id, "embroidery");
  assert.equal(published(doc).storyCover[0].x, 25);
  assert.deepEqual(published(doc).review, original.review);
  apply("draft", []);
  apply("publish");
  assert.deepEqual(published(doc).storyCover, []);
  apply("draft", slot.history[1].items);
  apply("publish");
  assert.deepEqual(published(doc), original);
});
test("Block deletion of originals, active or draft photos and invalid edits", async () => {
  const doc = initialMedia();
  const run = (action, items, id = "hero") =>
    editMedia(doc, { key: "hero", action, items, id });
  assert.throws(() => run("archive"));
  assert.throws(() => run("draft", [{ id: "hero", x: -10 }]));
  assert.throws(() =>
    run("draft", [{ id: "other", url: "https://example.test" }]),
  );
  assert.throws(() => run("draft", [{ id: "hero" }, { id: "rose" }]));
  doc.library.push({
    id: "local",
    publicId: "khans-couture/website/uploads/test",
  });
  run("draft", [{ id: "local" }]);
  assert.throws(() => run("archive", null, "local"));
  run("discard");
  run("archive", null, "local");
  assert.throws(() => run("draft", [{ id: "local" }]));
  run("restore", null, "local");
  assert.throws(() => run("delete", null, "local"));
  for (const s of doc.slots) s.live = [];
  run("archive");
  assert.throws(() => run("delete"));
  await assert.rejects(addUpload({ buffer: Buffer.from("text") }, {}), /JPEG/);
});
