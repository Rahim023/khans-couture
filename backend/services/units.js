// Lengths are sold by the centimetre. Round only the extended line to paise.
export const validAmount = (n, unit) =>
  Number.isFinite(n) &&
  n >= 0 &&
  (unit === "metre"
    ? /^\d+(\.\d{1,2})?$/.test(String(n))
    : Number.isSafeInteger(n));
export const precision = (n) => Math.round(n * 100) / 100;
export const extended = (paise, qty) =>
  Math.round((paise * Math.round(qty * 100)) / 100);
export function selection(product, line, check) {
  const metre = product.sellingUnit === "metre";
  check(
    line.stitching === undefined || typeof line.stitching === "boolean",
    "Check stitching preference.",
  );
  check(
    !line.stitching ||
      (product.collections?.includes("unstitched") &&
        (!metre || product.unstitchedType === "fabric")),
    "Stitching is available for suits and fabric only.",
  );
  return {
    ...(metre ? { sellingUnit: "metre" } : {}),
    ...(line.stitching ? { stitching: true } : {}),
  };
}
