import { nextSequence } from "./idService.js";

export async function nextInvoiceNumber(source, db) {
  if (source === "showroom") {
    if (!db) throw Error("Showroom invoice requires inventory database.");
    const { rows } = await db.query(`SELECT nextval('"KcPosInvoice"') n`);
    return "INV-SR-" + String(rows[0].n).padStart(6,"0");
  }
  if (source === "website")
    return "INV-WEB-" + String(await nextSequence("invoice-website")).padStart(6,"0");
  throw Error("Invalid invoice channel");
}
