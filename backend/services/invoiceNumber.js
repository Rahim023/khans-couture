import { nextSequence } from "./idService.js";

// One persistent, atomic counter for every invoice, independent of channel,
// order category, or the database where the issued invoice is stored.
// Existing invoice snapshots/identifiers are never rewritten.
export async function nextInvoiceNumber(source) {
  if (!["showroom", "website"].includes(source)) throw Error("Invalid invoice channel");
  let value;
  try {
    value = await nextSequence("invoice-global");
  } catch (error) {
    // Two servers may try to create the counter concurrently on first use.
    if (error?.code !== 11000) throw error;
    value = await nextSequence("invoice-global");
  }
  if (!Number.isSafeInteger(value) || value < 1)
    throw Error("Invalid invoice sequence");
  return "KC-INV-" + String(value).padStart(4, "0");
}
