import { SiteImage } from "../media/Media";
import React, { useState } from "react";
import { Dialog } from "./Common";
export const sizes = ["XS", "S", "M", "L", "XL", "XXL"];
export function SizeGuide({ close }) {
  const [cm, set] = useState(false);
  return (
    <Dialog close={close} title="Size guide">
      <h2>How to measure</h2>
      <p>Keep a soft tape level and close to the body.</p>
      <div className="at-guide">
        <SiteImage slot="measure" src="/kc/measure.webp" alt="Body measurement points" />
        <div>
          {[
            "Shoulder · Across the back from seam to seam",
            "Bust · Around the fullest part of your chest",
            "Waist · Around your natural waist",
            "Hips · Around the fullest part",
            "Inseam · From inner leg seam to ankle",
          ].map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      </div>
      <h3>Women’s size chart</h3>
      <p>Sample measurements only. Confirm your fit with the atelier.</p>
      <button className="at-under" onClick={() => set(!cm)}>
        Show {cm ? "inches" : "centimetres"}
      </button>
      <table>
        <thead>
          <tr>
            {["Size", "Bust", "Waist", "Hips"].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sizes.map((s, i) => (
            <tr key={s}>
              <td>{s}</td>
              {[32, 26, 35].map((v) => (
                <td key={v}>
                  {cm ? ((v + i * 2) * 2.54).toFixed(1) : v + i * 2}{" "}
                  {cm ? "cm" : "in"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
