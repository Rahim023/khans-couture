import React, { useState } from "react";
import { Check } from "lucide-react";
const parts = ["Primary", "Secondary", "Dupatta", "Embroidery"];
export function hex([h, s, v]) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
      .toString(16)
      .padStart(2, "0");
  };
  return "#" + f(5) + f(3) + f(1);
}
export function Picker({ tones, set }) {
  const [part, choose] = useState(parts[0]);
  const [h, s, v] = tones[part] || [345, 0.56, 0.51];
  function update(hue, saturation, value) {
    set({ ...tones, [part]: [hue, saturation, value] });
  }
  function drag(e) {
    const box = e.currentTarget.getBoundingClientRect(),
      clamp = (n) => Math.min(1, Math.max(0, n));
    update(
      h,
      clamp((e.clientX - box.left) / box.width),
      1 - clamp((e.clientY - box.top) / box.height),
    );
  }
  return (
    <>
      <div className="at-parts">
        {parts.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === part}
            onClick={() => choose(k)}
          >
            <i
              style={{ background: tones[k] ? hex(tones[k]) : "transparent" }}
            />
            {k}
            {part === k && <Check size={16} />}
          </button>
        ))}
      </div>
      <h3>{part} colour</h3>
      <div
        className="at-tone"
        style={{ backgroundColor: "hsl(" + h + " 100% 50%)" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
        }}
      >
        <i
          style={{
            left: s * 100 + "%",
            top: (1 - v) * 100 + "%",
            background: hex([h, s, v]),
          }}
        />
      </div>
      <input
        type="range"
        aria-label="Hue"
        min="0"
        max="360"
        step="any"
        className="at-hue"
        value={h}
        onChange={(e) => update(+e.target.value, s, v)}
      />
      <div className="at-row">
        <small>
          {tones[part]
            ? "Drag to adjust your shade."
            : "Choose a shade or leave it open."}
        </small>
        <button
          type="button"
          className="at-under"
          onClick={() => set({ ...tones, [part]: null })}
        >
          Clear
        </button>
      </div>
      <details>
        <summary>Fine-tune shade</summary>
        {["Saturation", "Brightness"].map((t, i) => (
          <label key={t}>
            {t}
            <input
              type="range"
              step="any"
              max="1"
              value={i ? v : s}
              onChange={(e) =>
                i
                  ? update(h, s, +e.target.value)
                  : update(h, +e.target.value, v)
              }
            />
          </label>
        ))}
      </details>
    </>
  );
}
