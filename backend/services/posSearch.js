// Ignore spaces, punctuation and common dialing prefixes. Never link accounts by phone.
const digits = (value) => String(value || "").replace(/\D/g, "");
const compact = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/gu, "");
function score(row, term) {
  const q = compact(term),
    name = compact(row.username);
  const phone = digits(row.phone),
    n = digits(term);
  if (!q) return 0;
  const code = compact(row.customerId);
  if (code && code === q) return 7;
  if (code && code.startsWith(q)) return 6;
  if (n && /^[\d\s+().-]+$/.test(term)) {
    if (!phone) return 0;
    if (phone === n) return 5;
    if (
      n.length >= 10 &&
      phone.length >= 10 &&
      n.slice(-10) === phone.slice(-10)
    )
      return 4;
    return phone.endsWith(n) ? 3 : phone.includes(n) ? 1 : 0;
  }
  return name === q ? 5 : name.startsWith(q) ? 3 : name.includes(q) ? 1 : 0;
}
export async function searchCustomers(db, User, term) {
  const q = String(term || "")
    .trim()
    .slice(0, 100);
  if (!q) return [];
  const [sales, web] = await Promise.all([
    db.query(
      `SELECT 'pos:'||id AS "_id",name AS username,phone,"customerId" FROM "Customer" WHERE "mongoUserId" IS NULL AND "customerId"<>'KC-WLK'`,
    ),
    User.find({ role: { $ne: "admin" } })
      .select("_id username phone customerId")
      .lean(),
  ]);
  const results = [];
  for (const row of [...web, ...sales.rows]) {
    const rank = score(row, q);
    if (rank)
      results.push({
        _id: String(row._id),
        username: row.username,
        customerId: row.customerId,
        phone: row.phone || "",
        rank,
      });
  }
  return results
    .sort((a, b) => b.rank - a.rank || a.username.localeCompare(b.username))
    .slice(0, 21)
    .map(({ rank, ...row }) => row);
}
