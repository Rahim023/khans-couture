import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseEntry } from "../controllers/intake.js";
const example = {
  id: randomUUID(),
  title: "Noor",
  category: "Suit",
  price: "6499",
  cost: "4000",
  status: "draft",
  collections: ["unstitched"],
  photos: ["a".repeat(64)],
  variants: [{ quantity: 1, colour: "Wine" }],
};
test("Single product opens one piece, keeping costs outside public data", () => {
  const entry = parseEntry(example);
  assert.equal(entry.data.stock, 1);
  assert.deepEqual(entry.data.colours, ["Wine"]);
  assert.equal(entry.cost, 4000);
  assert(!("cost" in entry.data));
});
test("Invalid variants and untrusted URLs cannot open stock", () => {
  for (const patch of [
    { variants: [] },
    { variants: [{ quantity: -1 }] },
    { variants: [{ quantity: 2.5 }] },
    { variants: [...example.variants, { quantity: 3, colour: "wine" }] },
    { variants: [{ size: "M", quantity: 2 }, { quantity: 1 }] },
    { photos: ["https://example.test/p.jpg"] },
    { cost: "-1" },
    { price: "0" },
    { collections: [] },
    { status: "unknown" },
    { cost: "" },
    { cost: 0 },
    { online: false, showroom: false },
    {
      variants: [
        { quantity: 1, size: "medium", colour: "Gray" },
        { quantity: 1, size: "M", colour: "Grey" },
      ],
    },
  ])
    assert.throws(() => parseEntry({ ...example, ...patch }));
});
test("Optional garment, embroidery and standard forms", () => {
  const e = parseEntry({
    ...example,
    category: "",
    variants: [{ quantity: 1, size: "mEDiuM", colour: "NAVY blue" }],
    fabric: "silk",
    bottom: "cotton",
    dupatta: "net",
    hasEmbroidery: false,
    embroidery: "Hand",
    online: false,
  });
  assert.deepEqual(e.options, [
    { quantity: 1, size: "M", colour: "Navy Blue" },
  ]);
  assert.equal(e.data.embroidery.type, "");
  assert.equal(e.data.fabric.dupatta, "Net");
  assert.equal(e.data.salesChannels.online, false);
  assert.equal(e.data.category, "Garment");
});
test("Fabric and dupatta use metres, suits keep whole pieces", () => {
  for (const unstitchedType of ["fabric", "dupatta"]) {
    const row = {...example,unstitchedType,variants:[{quantity:2.35}]};
    const {data,cost} = parseEntry(row);
    assert.equal(data.stock,2.35);
    assert.equal(data.sellingUnit,"metre");
    assert.equal(data.category.toLowerCase(),unstitchedType);
    assert.equal(cost,4000);
    assert.throws(()=>parseEntry({...row,variants:[{quantity:.005}]}));
    assert.throws(()=>parseEntry({...row,variants:[{quantity:2,size:"M"}]}));
    assert.throws(()=>parseEntry({...row,unstitchedType:"suit"}));
  }
});

test("A zero-price draft can open a zero-balance SKU; publication still requires a price", () => {
  const draft = { ...example, price: 0, cost: null, variants: [{ quantity: 0, colour: "Wine" }] };
  const entry = parseEntry(draft);
  assert.equal(entry.data.price, 0);
  assert.equal(entry.data.stock, 0);
  assert.equal(entry.cost, null);
  assert.throws(() => parseEntry({ ...draft, status: "published" }));
  assert.throws(() => parseEntry({ ...draft, status: "archived" }));
  assert.throws(() => parseEntry({ ...draft, variants: [{ quantity: 1, colour: "Wine" }] }));
});
