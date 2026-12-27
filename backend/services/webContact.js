import { database, mode } from "./inventory.js";
import { checkPhone } from "./studioCustomers.js";
import { validPhone, phoneKey } from "./customerIdentity.js";
import { SaleError } from "./pos.js";

// All web writes use the same per-number lock as showroom registrations.
// Never attach an account to an existing profile on a phone match.
export async function saveContact(data, id, save) {
  if (!validPhone(data.phone, data.country))
    throw new SaleError("Check your phone number and country code.");
  const key = phoneKey(data.phone, data.country);
  const write = async (db) => {
    await checkPhone(db, data.phone, id, data.country);
    const user = await save(key);
    if (db && id && user)
      await db.query(
        'UPDATE "Customer" SET phone=$1,name=$2,"updatedAt"=now() WHERE "mongoUserId"=$3',
        ["+" + key, user.username, String(id)],
      );
    return user;
  };
  if (mode() === "mongo") return write(null);
  const db = await database().connect();
  try {
    await db.query("BEGIN");
    const user = await write(db);
    await db.query("COMMIT");
    return user;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
export function contactError(res, error) {
  if (error instanceof SaleError || error?.code === 11000) {
    res
      .status(409)
      .json({
        message:
          "Check your phone and email. If already registered, use the existing account or contact the boutique.",
      });
    return true;
  }
  return false;
}
