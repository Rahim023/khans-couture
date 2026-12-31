import React from "react";
import { Plus, X } from "lucide-react";

export const extraGarments = (details) =>
  Object.keys(details)
    .filter((key) => /^Item \d+$/.test(key))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
    .map((key) => details[key]);
export const garmentTitle = (details) =>
  [details.Garment, ...extraGarments(details)].join(" · ");

export default function MoreGarments({ values, set, offset = 0 }) {
  const extras = extraGarments(values);
  function replace(rows) {
    const next = { ...values };
    extras.forEach((_, i) => delete next["Item " + (i + 2)]);
    rows.forEach((value, i) => {
      next["Item " + (i + 2)] = value;
    });
    set(next);
  }
  return (
    <div className="kc-more-items">
      {extras.map((value, index) => (
        <div key={index}>
          <label>
            Item {index + 2 + offset}
            <input
              required
              pattern=".*\S.*"
              maxLength={80}
              value={value}
              placeholder="Garment, fabric or size"
              autoFocus={!value}
              onChange={(e) =>
                replace(
                  extras.map((v, i) => (i === index ? e.target.value : v)),
                )
              }
            />
          </label>
          <button
            type="button"
            aria-label={"Remove item " + (index + 2 + offset)}
            onClick={() => replace(extras.filter((_, i) => index !== i))}
          >
            <X size={18} />
          </button>
        </div>
      ))}
      {extras.length + offset < 9 && (
        <button type="button" onClick={() => replace([...extras, ""])}>
          <Plus size={16} /> Add item
        </button>
      )}
      {!!extras.length && (
        <small>
          One order, one agreed price and one delivery date. Include any
          differences with each item.
        </small>
      )}
    </div>
  );
}
