function matchesCodes(items, codes) {
  const selected = new Set(
    String(codes || "")
      .split(/[,\n]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  return items.filter((p) =>
    [p._id, p.productCode, p.sku].some(
      (s) => s && selected.has(String(s).toLowerCase()),
    ),
  );
}
export function featuredEdits(items = [], settings = {}, ranked = []) {
  const active = (items || []).filter((p) => !p.isDemo);
  const lookup = new Map(active.map((p) => [String(p._id), p]));
  const best = ranked.map((id) => lookup.get(String(id))).filter(Boolean);
  const unique = (rows) =>
    [...new Map(rows.map((p) => [p._id, p])).values()].slice(0, 4);
  const hand = active.filter((p) => {
    const e = p.embroidery;
    const text = [
      e?.type,
      e?.description,
      e?.techniques,
      typeof e === "string" ? e : "",
      p.embroideryDetails,
      p.title,
      p.description,
      p.category,
    ]
      .flat()
      .join(" ");
    return (
      e?.enabled !== false &&
      !/machine.only|no hand embroidery/i.test(text) &&
      (/^(hand|handmade)$/i.test(e?.type?.trim?.() || "") ||
        /hand[- ]?(embroider|work|crafted embellish)|zardo[sz]i|dabka|aari|nakshi/i.test(
          text.trim(),
        ))
    );
  });
  const wedding = active.filter(
    (p) =>
      p.Wedding ||
      p.weddingSection ||
      /\b(weddings?|bridals?|mehendi|sangeet|nikah|nikkah|reception|lehenga)\b/i.test(
        [
          p.collections,
          p.section,
          p.sections,
          p.occasion,
          p.title,
          p.category,
          p.description,
        ]
          .flat()
          .join(" "),
      ),
  );
  return Object.fromEntries(
    Object.entries({
      "New arrivals": (items || []).slice(0, 4),
      "Best sellers": unique([
        ...best,
        ...active.filter((p) => p.merchandising?.isBestseller),
      ]),
      "Hand embroidered": unique([
        ...matchesCodes(active, settings.handPieces),
        ...hand,
      ]),
      "Wedding edit": unique([
        ...matchesCodes(active, settings.weddingPieces),
        ...wedding,
      ]),
    }).filter(([key, rows]) => rows.length || key === "New arrivals"),
  );
}
