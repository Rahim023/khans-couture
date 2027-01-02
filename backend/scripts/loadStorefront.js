// Read-only load test. Run on loopback or a dedicated staging environment only.
// Never send bulk test requests to the production store or payment endpoints.
const [target, requestArg = "1000", concurrencyArg = "100"] = process.argv.slice(2);
if (!target) {
  console.error("Usage: node scripts/loadStorefront.js http://127.0.0.1:5000/api 1000 100");
  process.exit(1);
}
const url = new URL(target);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
const staging = /(?:^|[.-])(staging|preview|test|dev)(?:[.-]|$)/i.test(url.hostname);
if (url.username || url.password || url.search || url.hash ||
    !(local || (url.protocol === "https:" && staging && process.env.KC_CONFIRM_STAGING_LOAD === "yes")) ||
    !["http:", "https:"].includes(url.protocol)) {
  throw Error("Use a dedicated, explicitly confirmed staging URL or a local API.");
}
const base = url.href.replace(/\/+$/, "");
if (!base.endsWith("/api")) throw Error("Use the API base ending in /api.");
const integer = (raw, max) => {
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw Error("Invalid load test size.");
  return n;
};
const count = integer(requestArg, 20000);
const concurrency = Math.min(count, integer(concurrencyArg, 1000));
const paths = [
  "/products/home", "/products/home", "/products/home", "/products/home",
  "/products/home", "/products/home", "/products/home",
  "/products?page=1&limit=24&sort=newest",
  "/products?page=1&limit=24&sort=featured",
  "/products/search?q=suit",
];
let next = 0, completed = 0, failed = 0, bytes = 0;
const statuses = {}, durations = [];
const start = performance.now();
async function worker() {
  while (next < count && !(completed >= 50 && failed / completed > 0.05)) {
    const i = next++;
    const began = performance.now();
    let status = "network-error";
    try {
      const response = await fetch(base + paths[i % paths.length], {
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
      status = String(response.status);
      bytes += (await response.arrayBuffer()).byteLength;
      if (!response.ok) failed++;
    } catch { failed++; }
    durations.push(performance.now() - began);
    statuses[status] = (statuses[status] || 0) + 1;
    completed++;
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
durations.sort((a, b) => a - b);
const duration = (performance.now() - start) / 1000;
const percentile = p => Math.round(durations[Math.max(0, Math.ceil(durations.length * p) - 1)]);
console.log(JSON.stringify({
  requests: completed, requested: count, concurrency, failures: failed, statuses,
  durationSeconds: Number(duration.toFixed(2)), requestsPerSecond: Math.round(completed / duration),
  p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
  decodedResponseBytes: bytes,
}, null, 2));
if (failed || completed !== count) process.exitCode = 1;
