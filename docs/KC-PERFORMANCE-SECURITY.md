# Khan's Couture — performance and security rollout

## Current changes

- Homepage returns up to four products per featured edit (at most 16 entries) and the exact available-product count instead of sending the whole catalogue. If the catalogue exceeds 2,000 products, the frontend falls back to the existing paginated API. It also falls back during independently deployed frontend/backend releases.
- Search suggestions use a debounced, cancellable eight-result endpoint; query text is escaped and length-bounded. Public filters accept scalar values only, pagination is bounded (100 rows per page, 500 pages), sorting has stable ID tie-breakers, and Mongo reads have execution deadlines. Four browse indexes were added to the Product schema.
- Browsing snapshots are process-local, bounded and shared among identical simultaneous requests (3-second server TTL; 10-second browser catalogue TTL). Successful admin mutations invalidate the server snapshots. Exact product detail has no retained cache: only simultaneous reads share the currently running operation. Checkout, accounts, payments, invoices and authoritative inventory writes are not cached or automatically retried.
- Public settings and website media use short process-local caches, with invalidation on edits. Published reviews have a 10-second bounded cache invalidated after authenticated review mutations. HTTP compression applies only to public product and public review routes.
- Public GETs omit the bearer token and unnecessary JSON request headers. The API client rejects absolute URLs, and only public GETs may retry a 503 once. Mongo pool size is limited to 20; PostgreSQL is unchanged at five connections. CORS preflights may be reused for ten minutes.
- Versioned, unsigned Cloudinary originals use width-based responsive derivatives with format/quality optimization and no cropping or upscaling. Unsupported or failed derivatives fall back to the original. Existing uploaded assets and product descriptions are unchanged. The homepage hero remains eager, while offscreen photography is lazy.
- Netlify static hashed assets retain immutable caching. The app shell is revalidated. Script CSP allows local JavaScript and Google Identity Services, denies inline executable scripts and preserves local/blob PDF workers. Legacy font inline handlers were removed.
- Patched Mongoose/MongoDB driver, Nodemailer, Axios, React Router, PDF.js and ExcelJS transitive dependencies. PDF.js is deliberately pinned to the audited 5.x release. Mongoose 9 uses an async password pre-save hook; backend requires Node >=22.13. Four high-severity advisories remain in the Prisma migration CLI/dependency chain; Prisma major upgrade and migration validation need separate staging work. Do not force-upgrade or apply database migrations against production to resolve an audit report.

## Release gate

This is not a production capacity certification. Test with a disposable staging MongoDB and PostgreSQL database, not the real customer or product data. Run:

```sh
cd backend
npm ci
npm test
npm audit --omit=dev
cd ../frontend
npm ci
npm test
npm run build
npm audit --omit=dev
```

Set the frontend's actual staging API URL for the build, and all required backend environment variables. Do not copy production secrets into a staging environment. Check the database connection, readiness, indexes, login, signup/verification/reset, Google login, product listing/search/detail, made-on-demand requests, checkout including simultaneous stock reservations, returns, POS, invoices/PDF, email delivery and real image URLs. Verify CSP with Google sign-in and printable invoice previews. A short browse snapshot can lag other server instances or a direct database edit by its TTL; checkout still confirms current stock and price.

Synthetic local tests exercise 1,000 simultaneous requests at the shared-read layer and 1,000 actual HTTP homepage requests (100 concurrent clients) against a mocked database. They do not prove the production servers or database can support those workloads. For a staging API, ramp read-only load gradually and stop at any nontrivial error rate:

```sh
cd backend
KC_CONFIRM_STAGING_LOAD=yes node scripts/loadStorefront.js https://your-staging-api.example.com/api 500 10
KC_CONFIRM_STAGING_LOAD=yes node scripts/loadStorefront.js https://your-staging-api.example.com/api 1000 50
KC_CONFIRM_STAGING_LOAD=yes node scripts/loadStorefront.js https://your-staging-api.example.com/api 2000 100
# Only if previous results and hosting/database metrics are healthy:
KC_CONFIRM_STAGING_LOAD=yes node scripts/loadStorefront.js https://your-staging-api.example.com/api 5000 500
KC_CONFIRM_STAGING_LOAD=yes node scripts/loadStorefront.js https://your-staging-api.example.com/api 10000 1000
```

The script refuses ordinary production hosts and follows no redirects. It makes no order/payment writes. For purchase load tests, use a separately approved disposable database and fake checkout/payment integration. Inspect p50/p95/p99 latency, 429/503/5xx rate, Render CPU/RAM/instance count, PostgreSQL connections/locks and Atlas query latency/index usage. Initial goals: <300 ms p95 for cached public API responses near the backend region, <1% failed requests, and no duplicate invoices, overselling, or unrecorded transactions. Actual international latency varies and cannot be zero.

## Before major advertising

1. Use an always-on Render backend; choose capacity by measured traffic and raise it gradually. Keep backend, Atlas and PostgreSQL in the same or nearby regions. Keep the two database pool budgets within their respective connection limits.
2. Keep Netlify and Cloudinary CDN delivery for photos and static assets. Prewarm popular image derivatives when launching a campaign if the Cloudinary plan permits. Do not CDN-cache authenticated, stock-sensitive, customer, checkout or admin responses.
3. Configure Cloudflare bot controls and rate limiting for login/OTP and abusive public searches on the intended API hostname. CORS is not a bot firewall. Restrict direct origin bypass only after verifying the Render routing path and health/ready probes; set TRUST_PROXY_HOPS only for a verified proxy chain. Do not blindly rate-limit a shared proxy IP.
4. Enable uptime alerts and monitor API duration/error rate, database connections, bandwidth, Cloudinary quota, and Core Web Vitals for Indian and Canadian customers. Escalate instance/DB capacity when real staging metrics justify it. Keep matched backups, tested restoration and rollback paths.
5. Review Prisma CLI upgrade separately and confirm actual migrations in staging. Do not deploy the major library updates automatically without the release-gate smoke tests.
