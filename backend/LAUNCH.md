# Khan’s Couture launch checks

## Before taking orders

1. In the backend environment, run `node scripts/launchCheck.js`. This checks settings offline. Keep database credentials, mail passwords, signing secrets and Cloudinary secrets on the server. Google sign-in uses the web client ID on the backend. This flow does not use a client secret.
2. Set the storefront’s `VITE_API_URL` to the HTTPS backend URL ending in `/api` before building. Add the exact storefront origin to the backend allowlist and to Google’s authorised JavaScript origins. Include each domain customers can use. Check direct visits to `/shipping` and `/faq` after publishing.
3. Before schema changes, take a matched backup as described below. Review and apply outstanding Prisma migrations with `npm run prisma:migrate:deploy` from the backend. Verify that catalogue SKUs have balances before enabling PostgreSQL inventory. Use `/api/ready` for readiness and `/api/health` for process health.
4. In Business settings, check the showroom address, Maps link, social profiles, WhatsApp number including country code and return policy. Confirm any delivery estimates and eligibility rules with the showroom. The storefront falls back to 30 days when no return policy is set.
5. Use a staging customer, test mailbox and a private test item. Verify Google login, delivery of signup and password reset codes, photo upload and review moderation. Confirm the WhatsApp recipient and message before sending to a test number. Check payment totals and inventory on the customer and admin sides. Do not record a second inventory sale after website confirmation.

## Paired backup and recovery

MongoDB holds website orders and customers. PostgreSQL holds inventory, POS, tailoring and business settings. Media is separate.

- Enable scheduled backups with both database providers. Before a release, pause checkout, POS and admin writes, wait for website stock changes to finish, then stop all writers including background workers. Take snapshots of both databases while writes are paused. Record both backup IDs, the UTC time, the deployed commit and the media backup location together. Resume writes once both snapshots are secured.
- Keep a separate protected copy of original media, including any persistent local uploads. A database snapshot alone cannot restore images.
- Rehearse restoration into two **new isolated databases** with outbound messages disabled. Restore the matching release and media references. Before starting the app, compare order totals, payments, invoices and SKU balances with the snapshot records. Check that each automatically deducted order has its matching website stock movement, and that cancellations have a single reversal. Inspect any pending stock changes before starting recovery.
- Start one isolated backend against the restored pair. Verify readiness, sign-in, product images and the same totals after recovery. Do not switch production over if the databases disagree. Keep the prior pair intact until reconciliation is complete.
