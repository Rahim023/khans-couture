import test from "node:test";
import assert from "node:assert/strict";
import { api, publicApi, API_BASE_URL } from "./api.js";

test("public browsing does not send private authorization", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: () => "private-token" },
  });
  try {
    const reply = config => Promise.resolve({
      data: config.headers.get("Authorization") || null, status: 200, statusText: "OK", headers: {}, config,
    });
    assert.equal((await publicApi.get("/products", { adapter: reply })).data, null);
    assert.equal((await api.get("/cart", { adapter: reply })).data, "Bearer private-token");
    for (const url of ["https://example.org", "//example.org", "/\\example.org", "/a\n"]) {
      await assert.rejects(api.get(url, { adapter: reply }), /Invalid API route/);
    }
    await assert.rejects(api.get("/cart", { baseURL: "https://example.org", adapter: reply }), /Invalid API route/);
    assert.ok(API_BASE_URL.endsWith("/api"));
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});

test("busy public GET retries once; public POST never retries", async () => {
  let calls = 0;
  const busy = config => {
    calls++;
    if (calls === 1) return Promise.reject(Object.assign(new Error("busy"), {
      config, response: { status: 503, headers: { "retry-after": "0" }, config },
    }));
    return Promise.resolve({ data: "ok", status: 200, statusText: "OK", headers: {}, config });
  };
  assert.equal((await publicApi.get("/products", { adapter: busy })).data, "ok");
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(publicApi.post("/products", {}, { adapter: busy }), /busy/);
  assert.equal(calls, 1);
});
