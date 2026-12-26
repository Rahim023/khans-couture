import { Choice, Details, Visibility, Profit } from "./Settings";
import React, { useEffect, useState } from "react";
import { Star, Plus, Upload } from "lucide-react";
import { blank, labels, photos, issue, send } from "./batch";
import "./intake.css";
export function Thumb({ photo }) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(photo.file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [photo.file]);
  return src ? <img src={src} alt={photo.file.name} /> : null;
}
export function Pick({ add, folder = false, children }) {
  const [err, fail] = useState("");
  return (
    <>
      <label className="bi-btn">
        {children}
        <input
          type="file"
          multiple
          {...(folder ? { webkitdirectory: "" } : {})}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            try {
              fail("");
              add(photos(e.target.files));
            } catch (x) {
              fail(x.message);
            }
            e.target.value = "";
          }}
        />
      </label>
      {err && <span role="alert">{err}</span>}
    </>
  );
}
export function Field({ name, value, set, type = "text", hint }) {
  return (
    <label>
      {name}
      <input
        type={type}
        min={type === "number" ? 0 : undefined}
        step="any"
        placeholder={hint}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Editor({ row: r, update }) {
  const field = (key, name, type) => (
    <Field
      name={name}
      type={type}
      value={r[key]}
      set={(v) => update({ [key]: v })}
    />
  );
  const rearrange = (p, remove = false) => {
    const rest = r.photos.filter((x) => x !== p);
    update({ photos: remove ? rest : [p, ...rest] });
  };
  return (
    <>
      <div className="bi-pics">
        {r.photos.map((p, i) => (
          <div key={p.id}>
            <button
              type="button"
              aria-label={"Set cover " + p.file.name}
              onClick={() => rearrange(p)}
            >
              <Thumb photo={p} />
              {i === 0 && <Star size={19} />}
            </button>
            <button type="button" onClick={() => rearrange(p, true)}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <Pick add={(p) => update({ photos: r.photos.concat(p) })}>
        <Plus size={16} /> Add photos
      </Pick>
      <p>Tap a photo to set the cover. Up to 40 per product.</p>
      {field("title", "Product name")}
      <div className="bi-fields">
        {field("cost", "Cost (₹)", "number")}
        {field("price", "Selling price (₹)", "number")}
      </div>
      <Profit
        cost={r.cost}
        price={r.price}
        set={(price) => update({ price })}
      />
      <Details r={r} update={update} />
      <b>Collections</b>
      <div className="bi-fields">
        {Object.entries(labels).map(([k, v]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={r.collections.includes(k)}
              onChange={(e) =>
                update({
                  collections: e.target.checked
                    ? [...r.collections, k]
                    : r.collections.filter((c) => c !== k),
                })
              }
            />{" "}
            {v}
          </label>
        ))}
      </div>
      <label>
        Description
        <textarea
          value={r.description}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      <label>
        Stock type
        <select
          value={r.variants ? "many" : "one"}
          onChange={(e) =>
            update({
              variants:
                e.target.value === "one"
                  ? undefined
                  : [
                      { size: r.size, colour: r.colour, stock: r.stock },
                      { size: "", colour: "", stock: "1" },
                    ],
            })
          }
        >
          <option value="one">Single product</option>
          <option value="many">Size / colour variants</option>
        </select>
      </label>
      {(r.variants || [r]).map((v, i) => (
        <div key={i} className="bi-options">
          {["colour", "size", "stock"]
            .filter(
              (k) =>
                k !== "size" ||
                r.variants ||
                !r.collections.includes("unstitched") ||
                v.size,
            )
            .map((k) =>
              k !== "stock" ? (
                <Choice
                  key={k}
                  kind={k}
                  value={v[k]}
                  set={(val) =>
                    update(
                      r.variants
                        ? {
                            variants: r.variants.map((o, j) =>
                              i === j ? { ...o, [k]: val } : o,
                            ),
                          }
                        : { [k]: val },
                    )
                  }
                />
              ) : (
                <Field
                  key={k}
                  name={{ colour: "Colour", size: "Size", stock: "Stock" }[k]}
                  type={k === "stock" ? "number" : "text"}
                  value={v[k]}
                  set={(val) =>
                    update(
                      r.variants
                        ? {
                            variants: r.variants.map((o, j) =>
                              i === j ? { ...o, [k]: val } : o,
                            ),
                          }
                        : { [k]: val },
                    )
                  }
                />
              ),
            )}
          {r.variants && r.variants.length > 1 && (
            <button
              type="button"
              aria-label="Remove variant"
              onClick={() =>
                update({ variants: r.variants.filter((_, j) => i !== j) })
              }
            >
              ×
            </button>
          )}
        </div>
      ))}
      {r.variants && r.variants.length < 100 && (
        <button
          type="button"
          onClick={() =>
            update({
              variants: [...r.variants, { size: "", colour: "", stock: "1" }],
            })
          }
        >
          + Add variant
        </button>
      )}
      <p>SKUs and opening balances are created automatically.</p>
    </>
  );
}
export function Single({ refresh }) {
  const [r, set] = useState(blank),
    [status, choose] = useState("draft"),
    [busy, lock] = useState(false),
    [note, say] = useState("");
  async function create() {
    if (issue(r)) return say(issue(r));
    lock(true);
    try {
      const data = await send(r, status, () => say("Uploading photos…"));
      say("Saved " + data.skus.join(", "));
      set(blank());
      choose("draft");
      refresh();
    } catch (e) {
      say(e.response?.data?.message || "Check your connection and retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="bi bi-card">
      <h2>Add product</h2>
      <fieldset disabled={busy}>
        <Editor row={r} update={(v) => set({ ...r, ...v })} />
        <Visibility value={status} set={choose} />
        <button className="bi-btn main" onClick={create}>
          <Upload size={16} />
          {busy ? "Saving…" : "Create product"}
        </button>
      </fieldset>
      <p role="status">{note}</p>
    </div>
  );
}
