// Only infer a country for local numbers in KC's main markets.
export const digits = (value) => String(value ?? "").replace(/\D/g, "");
export function phoneKey(value, country = "India") {
  const raw = String(value ?? "").trim();
  const n = digits(raw);
  if (raw.startsWith("+")) return n;
  if (n.startsWith("00")) return n.slice(2);

  const region = String(country || "India")
    .trim()
    .toLowerCase();
  const prefix = new Map([
    ["uk", "44"],
    ["united kingdom", "44"],
    ["australia", "61"],
    ["germany", "49"],
    ["france", "33"],
  ]).get(region);
  if (prefix && n.startsWith("0")) return prefix + n.slice(1);
  if (n.length !== 10) return n;
  if (/^(canada|ca|us|usa|united states( of america)?)$/.test(region))
    return "1" + n;
  return /^(india|in)$/.test(region) ? "91" + n : n;
}
export function validPhone(value, country) {
  const raw = String(value ?? "").trim();
  return (
    /^\+?[\d ().-]{7,30}$/.test(raw) &&
    /^[1-9]\d{6,14}$/.test(phoneKey(raw, country))
  );
}
export const WALK_ID = "KC-WLK";
export async function walkIn(db) {
  // The transaction lock also protects simultaneous first sales at two tills.
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    WALK_ID,
  ]);
  let row = (
    await db.query(
      'SELECT * FROM "Customer" WHERE "customerId"=$1 FOR UPDATE',
      [WALK_ID],
    )
  ).rows[0];
  if (!row) {
    row = (
      await db.query(
        `INSERT INTO "Customer"(id,"customerId",name,"updatedAt")
      VALUES($1,$1,'Walk-in customer',now()) RETURNING *`,
        [WALK_ID],
      )
    ).rows[0];
  }
  if (
    row.phone ||
    row.email ||
    row.mongoUserId ||
    row.name !== "Walk-in customer"
  )
    throw new Error(
      "Reserved walk-in identity conflicts with a registered customer.",
    );
  return {
    id: row.id,
    customerId: WALK_ID,
    name: row.name,
    phone: "",
    type: "Walk-in",
    source: "Showroom",
  };
}
