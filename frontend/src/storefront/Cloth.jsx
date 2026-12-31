import React from "react";
import { useMember } from "../access/Member";
export const canStitch = (p) =>
  p?.collections?.includes("unstitched") &&
  (p.sellingUnit !== "metre" || p.unstitchedType === "fabric");
export const validQuantity = (p, n) =>
  n > 0 &&
  n <= 999 &&
  (p?.sellingUnit === "metre"
    ? /^\d+(\.\d{1,2})?$/.test(String(n))
    : Number.isInteger(n));
export function Stitch({ product, checked, change }) {
  const { requireLogin } = useMember();
  if (!canStitch(product)) return null;
  return (
    <label className="kc-tailor" onClickCapture={requireLogin}>
      <input
        type="checkbox"
        checked={!!checked}
        onChange={(e) => change(e.target.checked)}
      />
      <span>
        Stitch this for me
        <small>
          We’ll confirm measurements and stitching charges separately.
        </small>
      </span>
    </label>
  );
}
export function Length({ value, change, stock }) {
  const { requireLogin, token } = useMember();
  return (
    <label className="kc-length" onClickCapture={requireLogin}>
      Length (m)
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0.01"
        max={stock || 999}
        required
        readOnly={!token}
        value={value ?? ""}
        onChange={(e) => change(e.target.value === "" ? "" : Number(e.target.value))}
      />
      {stock > 0 && <small>{stock} m available</small>}
    </label>
  );
}
