# Khan’s Couture • Product and inventory setup

This patch targets feature/kc-v2 at c0c0142. It uses the pg driver already installed in backend and the tables already defined in the repository's Prisma migration. It does not seed, convert or publish your existing catalogue. Keep backend and frontend on the same revision.

## 1. Review the existing catalogue

In PowerShell, from the repository root, run the following against your development MongoDB. Keep credentials in backend/.env. Do not paste connection strings into chat.

```powershell
cd backend
npm test
node scripts/auditInventory.js
```

The script only reads. It checks online candidates in Products, reports missing collection assignments, missing photos, duplicate codes, invalid prices and quantities, and counts legacy signatures separately. An ID used in place of a product code is a review item. The audit cannot distinguish unmarked sample products from genuine inventory. Review all sample records manually. Never import the placeholder counts as opening balances.

With KC_INVENTORY_MODE unset or set to mongo, the shop still reads MongoDB stock. The Inventory tab explains how to enable setup. In Admin → Products, assign at least one collection and choose Draft, Published or Archived. New products default to draft. Archive hides the record and keeps its history. To restore, edit the archived product and publish it again. Legacy signatures remain separate. Luxury Prêt combines them with Products tagged luxury-pret.

## 2. Prepare a separate development PostgreSQL database

Using pgAdmin, create an empty development database such as kc_inventory_dev. Use a database account with permission to run the existing Prisma migrations. In backend/.env set DATABASE_URL to your own PostgreSQL connection string and KC_INVENTORY_MODE=setup. Use the default public schema. A local example is postgresql://USERNAME:PASSWORD@localhost:5432/kc_inventory_dev. URL-encode special characters in the username or password. Keep your MongoDB development connection in MONGO_URL. Local PostgreSQL is sufficient.

From backend, after checking the target is the intended development database, run

```powershell
npm run prisma:validate
npm run prisma:migrate:deploy
node scripts/auditInventory.js
npm run dev
```

The deploy command runs all pending repository migrations, including the original business tables. It writes to PostgreSQL. Do not run it against a production or unmanaged database. Start the frontend in another terminal with npm run dev from frontend.

## 3. Verify one product before switching

1. Choose a real product in Admin → Inventory. Use setup mode to enter actual counts while the shop continues to use MongoDB.
2. Give each size and colour combination its own unique SKU. Choose the option fields before creating the first SKU. Keep those same fields for every SKU of the product. Leave both blank for a single standard SKU. This panel handles whole pieces and sets. Metre-based items need a separate workflow.
3. Enter the physically counted quantity and a reason. Example for a test product only — an opening of four followed by a sale of one results in three units. Returns and purchases add units. Damage and sales subtract units. Correction sets the absolute on-hand total. Stock movements store signed deltas, timestamp, reason and admin ID. The most recent 15 are shown.
4. Recheck each product and run the audit again. Check draft status, real photos, correct product codes, all variants and any differences from MongoDB. The shop must have an opening SKU for every standard product you intend to sell from stock before the switch.
5. Only after reconciliation, change KC_INVENTORY_MODE to postgres and restart the backend. Missing SKU rows show zero. A database outage returns an error instead of trusting stale MongoDB counts. Test size selection, product details, the cart, the homepage count and out-of-stock requests in development.

## Bulk stock movements

In Admin → Inventory, filter stock by search, status, collection or channel, select existing SKU rows individually or select all matching results across pages, then choose **Bulk edit stock**. A batch can include up to 250 SKUs.

Choose Add stock, Return stock, Record damage, Correct stock count or Record stock sale (available only for products enabled for showroom sales). Enter a shared quantity or override individual SKU quantities, including fractional metres for metre-based products. Correction is the new on-hand count, not a delta. Enter a reason and review the projected balances before recording.

All selected changes and their stock movement entries are committed together in PostgreSQL. Stale on-hand quantities, insufficient unreserved stock, invalid units, duplicates, or unavailable products reject the batch without partial updates. Reload inventory and check history if the result cannot be confirmed. Existing SKU identifiers and product data are not edited; create missing SKUs through the existing single-product flow. Record stock sale only for an already-confirmed stock deduction; the editor does not create a POS sale, payment or invoice. No database migration is needed.

## Stock ownership

MongoDB owns catalogue data, prices, photos, publication and collection membership. New product photos store the secure Cloudinary URL and public ID. Custom orders retain their URL arrays. Existing photos are not reuploaded. PostgreSQL stores a reference snapshot when SKUs are added. ProductReference uses sourceType products and the MongoDB ID as sourceId. Its title and price are reference values, not a second live catalogue. In postgres mode, stock for Products comes exclusively from Inventory quantity less reserved. The legacy signatures collection continues to use its own stock.

No automatic data sync or dual writing occurs. Switching back to mongo after sales will expose old counts unless reconciled first. During setup, reconcile any showroom activity before switching. Guest carts and WhatsApp enquiries do not reserve stock. Online enquiries, existing order screens and this inventory journal are separate. Record a confirmed sale exactly once in Inventory. Automatic POS deductions and reservation expiry are outside this update.

## Verification

The PostgreSQL integration test is skipped by default. To run it, set KC_TEST_DATABASE_URL to a disposable local test database with schema creation rights and use npm test. It creates and drops its own randomized test schema. Do not use production credentials. No Cloudinary or MongoDB credentials are needed for the unit tests.
