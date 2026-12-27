import React from "react";
export default function CodeSlot({ value, onChange }) {
  return (
    <label>
      Six-digit email code
      <input
        className="ka-code"
        value={value}
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        placeholder="000000"
        onChange={(e) =>
          onChange(e.target.value.replace(/\D/g, "").slice(0, 6))
        }
      />
    </label>
  );
}
