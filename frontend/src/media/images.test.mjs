import test from "node:test";
import assert from "node:assert/strict";
import { cloudImage, responsiveImage, retryOriginal } from "./images.mjs";

const original = "https://res.cloudinary.com/demo/image/upload/v123/products/suit.jpg";
test("responsive delivery keeps original product ID and uses only size/format/quality", () => {
  assert.equal(cloudImage(original, 540), "https://res.cloudinary.com/demo/image/upload/c_limit,w_540,f_auto,q_auto:good/v123/products/suit.jpg");
  const props = responsiveImage(original, "detail");
  assert.match(props.srcSet, /w_480.* 480w/);
  assert.match(props.srcSet, /w_1600.* 1600w/);
  assert.equal(responsiveImage(original, "thumb").sizes, "120px");
});
test("signed, transformed, unknown and local URLs are unchanged", () => {
  for (const url of [
    "/kc/hero.webp", "https://example.org/image.jpg", original + "?signature=x",
    original.replace("/v123/", "/s--signed--/v123/"),
    original.replace("/v123/", "/c_fill,w_200/v123/"),
    original.replace("res.cloudinary.com", "res.cloudinary.com.example.org"),
  ]) assert.deepEqual(responsiveImage(url), { src: url });
});
test("failed derivative retries unmodified original once", () => {
  const attrs = { srcset: "x", sizes: "100vw" };
  const el = { src: "", getAttribute: k => attrs[k], removeAttribute: k => delete attrs[k] };
  assert.equal(retryOriginal(el, original), true);
  assert.equal(el.src, original);
  assert.equal(retryOriginal(el, original), false);
});
