import React, { useState } from "react";
export default function CodeSlot({ value, onChange }) {
  const [cursor, select] = useState(0);
  return (
    <label>
      Six-digit email code
      <span className="ka-slots">
        <input
          className="ka-code"
          value={value}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          required
          onSelect={(e) => select(e.target.selectionStart)}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "").slice(0, 6);
            onChange(next);
            select(next.length);
          }}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={i === Math.min(cursor, 5) ? "ka-current" : ""}
          >
            {value[i] ? <b key={value[i]}>{value[i]}</b> : null}
          </span>
        ))}
      </span>
    </label>
  );
}
