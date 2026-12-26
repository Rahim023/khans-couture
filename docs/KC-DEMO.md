# Local development catalogue

This update follows the inventory patch. Keep KC_INVENTORY_MODE=setup. Leave ENABLE_DEMO_DATA off. The existing seed script and markDemoProducts script are not needed.

## Preview first

Set these in backend/.env and keep that file private.

```dotenv
NODE_ENV=development
KC_INVENTORY_MODE=setup
KC_SHOW_DEMOS=true
```

From backend run `node scripts/demoCatalogue.js --dry-run`. Review the IDs, collections, basis and fallback image. The command only reads. Expect 67 numbered records and two UUIDs. Check that every record is still a sample. No titles, prices, stock quantities or IDs are replaced on valid existing products. Missing fields get sample values. Inferred collections can be multiple, and unknown categories are assigned a collection cyclically for UI testing. Bestseller and embroidery examples, sizes and colours are test data. One missing photo can use existing artwork from frontend/public/kc.

## Convert only after review

From backend run `node scripts/demoCatalogue.js --apply` once. Use a development MongoDB Atlas database or replica set that supports transactions. Stop if the target is wrong or the review is unexpected. The script requires exactly the audited IDs in KhansCouture_dev. The before and after documents are stored in KC_DemoBackup_v2 in the same transaction. Repeat runs skip the converted batch. No Cloudinary uploads, PostgreSQL stock movements or changes to signatures occur.

Restart the API and refresh the frontend. Preview products are marked Demo and available to anyone who can reach the development API. Keep it local. Test the four collections, featured tabs, product details, wishlist and cart. Use a fresh browser profile to avoid old guest cart data. Demo orders through the product, cart and checkout WhatsApp buttons are blocked. The real inventory panel excludes demo products. The normal inventory audit counts only online candidates outside the demo set. A count of zero is expected if these are still the only Products records.

## Hide or undo

Set KC_SHOW_DEMOS=false and restart the API to hide the sample catalogue. The production guard also excludes the 69 reserved IDs and marked demos. Do not reuse those IDs for real stock. Remove old demo cart and wishlist items during preview if needed. Browser storage is separate from MongoDB.

To restore original records while still in development setup mode, run `node scripts/demoCatalogue.js --rollback` from backend. It restores only this batch and removes its backup entries in one transaction. Rollback refuses to overwrite records that changed after conversion. Restored items regain their original flags. Disabling preview is preferable to rollback when preparing for launch. This update does not archive the records.
