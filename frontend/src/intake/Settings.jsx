import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { api } from "../services/api";
import { labels } from "./batch";
import "./settings.css";
const C = createContext(null);
const names = {
  category: "Garment type",
  colour: "Colour",
  size: "Size",
  fabric: "Fabric",
  embroidery: "Embroidery type",
  technique: "Technique",
};
const swatches = {
  wine: "#722f37",
  maroon: "#800000",
  "navy blue": "#152a49",
  "royal blue": "#4169e1",
  "bottle green": "#165043",
  ivory: "#ffffef",
  "dusty pink": "#d5a2a6",
};
export function Provider({ children }) {
  const [cfg, set] = useState(null),
    [note, say] = useState("");
  async function save(kind, value, remove = false) {
    try {
      const { data } = kind
        ? await api.put("/admin/product-settings", { kind, value, remove })
        : await api.get("/admin/product-settings");
      set(data);
      say("");
      return true;
    } catch (e) {
      say(e.response?.data?.message || "Settings unavailable. Retry.");
      return false;
    }
  }
  useEffect(() => {
    save();
  }, []);
  return (
    <C.Provider value={{ cfg, save }}>
      {note && (
        <button role="alert" onClick={() => save()}>
          {note}
        </button>
      )}
      {children}
    </C.Provider>
  );
}
export const useSettings = () => useContext(C);
export function Choice({ kind, name, value = "", set, add = true }) {
  const { cfg, save } = useSettings(),
    id = useId();
  const list = cfg?.[kind] || [];
  const [note, say] = useState("");
  return (
    <div className="kc-choice">
      <label>
        {name || names[kind]}
        <span>
          {kind === "colour" && value && (
            <i
              style={{
                backgroundColor: swatches[value.toLowerCase()] || value,
              }}
            />
          )}
          <input
            autoComplete="off"
            placeholder="Search or type"
            list={id}
            value={value}
            maxLength={kind === "size" ? 40 : kind === "colour" ? 60 : 100}
            onChange={(e) => {
              say("");
              set(e.target.value);
            }}
          />
        </span>
      </label>
      <datalist id={id}>
        {list.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {add &&
        value.trim() &&
        !list.some((x) => x.toLowerCase() === value.trim().toLowerCase()) && (
          <button
            type="button"
            onClick={async () => {
              if (await save(kind, value)) say("Saved");
            }}
          >
            + Save to list
          </button>
        )}
      {note && <small role="status">{note}</small>}
    </div>
  );
}
function ListEditor({ kind }) {
  const { cfg, save } = useSettings(),
    [v, set] = useState("");
  return (
    <div className="bi-card">
      <Choice kind={kind} value={v} set={set} add={false} />
      <button
        className="bi-btn"
        disabled={!v.trim()}
        onClick={async () => {
          if (await save(kind, v)) set("");
        }}
      >
        Add option
      </button>
      <div className="kc-chips">
        {cfg[kind].map((x) => (
          <button
            key={x}
            title={"Remove " + x + " from suggestions"}
            onClick={() => save(kind, x, true)}
          >
            {x} ×
          </button>
        ))}
      </div>
    </div>
  );
}
export function Limits({ kind }) {
  const { cfg, save } = useSettings(),
    [vals, set] = useState(cfg[kind]),
    [note, say] = useState("");
  return (
    <div className="bi-card">
      <h2>{kind === "prefixes" ? "SKU prefixes" : "Low stock thresholds"}</h2>
      <p>
        {kind === "prefixes"
          ? "Only future products use these codes. Use 2–6 letters or digits."
          : "Alert at or below this quantity per SKU. Zero alerts only when sold out."}
      </p>
      <div className="bi-fields">
        {Object.entries(vals).map(([k, v]) => (
          <label key={k}>
            {labels[k] || "Kurti"}
            <input
              type={kind === "prefixes" ? "text" : "number"}
              min="0"
              value={v}
              onChange={(e) => {
                say("");
                set({
                  ...vals,
                  [k]:
                    kind === "prefixes"
                      ? e.target.value.toUpperCase()
                      : e.target.value === ""
                        ? ""
                        : Number(e.target.value),
                });
              }}
            />
          </label>
        ))}
      </div>
      <button
        className="bi-btn main"
        onClick={async () => {
          if (await save(kind, vals)) say("Saved");
          else say("Could not save. Check the values and try again.");
        }}
      >
        Save {kind}
      </button>{" "}
      <span role="status">{note}</span>
    </div>
  );
}
export function Settings() {
  const { cfg } = useSettings();
  return cfg ? (
    <div className="bi">
      <p>
        Shared suggestions for single products and bulk editing. Removing a
        suggestion keeps existing products unchanged.
      </p>
      <div className="bi-grid">
        {Object.keys(names).map((k) => (
          <ListEditor kind={k} key={k} />
        ))}
      </div>
      <Limits kind="thresholds" />
      <Limits kind="prefixes" />
    </div>
  ) : (
    <p>Loading settings…</p>
  );
}
export function Visibility({ value, set, bulk = false }) {
  return (
    <div className="kc-vis">
      <label>
        Visibility
        <select value={value} onChange={(e) => set(e.target.value)}>
          {bulk && <option value="">Keep existing</option>}
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </label>
      <p>
        Draft — hidden while you prepare it.
        <br />
        Published — available on enabled channels.
        <br />
        Archived — off sale with history retained.
      </p>
    </div>
  );
}
export function Details({ r, update, bulk = false }) {
  const metres = r.collections?.includes("unstitched") && ["fabric","dupatta"].includes(r.unstitchedType);
  const choice = (kind, key = kind, name) => (
    <Choice
      name={name}
      kind={kind}
      value={r[key] || ""}
      set={(v) => update({ [key]: v })}
    />
  );
  const emb =
    r.hasEmbroidery ?? (r.embroidery ? true : bulk ? undefined : false);
  return (
    <>
      <div className="bi-fields">
        {!metres && choice("category")}
        {choice("fabric", "fabric", metres?"Material":"Fabric / top")}
      </div>
      {!metres && <details open={!!(r.bottom || r.dupatta) || undefined}>
        <summary>Different fabrics for each piece</summary>
        <div className="bi-fields">
          {choice("fabric", "bottom", "Bottom")}
          {choice("fabric", "dupatta", "Dupatta")}
        </div>
      </details>}
      <label>
        Embroidered?
        <select
          value={emb === undefined ? "" : emb ? "yes" : "no"}
          onChange={(e) =>
            update({
              hasEmbroidery:
                e.target.value === "" ? undefined : e.target.value === "yes",
              embroidery: "",
              techniques: [],
            })
          }
        >
          {bulk && <option value="">Keep existing</option>}
          <option value="no">No</option>
          <option value="yes">Yes</option>
        </select>
      </label>
      {emb && (
        <div className="bi-fields">
          {choice("embroidery")}
          <Choice
            kind="technique"
            value={r.techniques?.[0] || ""}
            set={(v) =>
              update({
                techniques: [v, ...(r.techniques || []).slice(1)].filter(
                  Boolean,
                ),
              })
            }
          />
        </div>
      )}
      <details>
        <summary>Sales channels and stock alerts</summary>
        {bulk ? (
          <label>
            Sales channels
            <select
              value={r.channel || ""}
              onChange={(e) => update({ channel: e.target.value })}
            >
              <option value="">Keep existing</option>
              <option value="both">Both</option>
              <option value="online">Online only</option>
              <option value="showroom">Showroom only</option>
            </select>
          </label>
        ) : (
          ["online", "showroom"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={r[k] !== false}
                onChange={(e) => update({ [k]: e.target.checked })}
              />{" "}
              {k === "online" ? "Online store" : "Physical showroom"}
            </label>
          ))
        )}
        <label>
          Low stock at
          <input
            type="number"
            min="0"
            max="99999"
            placeholder="Collection default"
            value={r.threshold ?? ""}
            onChange={(e) => update({ threshold: e.target.value })}
          />
        </label>
      </details>
    </>
  );
}
export function Profit({ cost, price, set }) {
  const [rate, change] = useState("");
  return (
    <details>
      <summary>Pricing and gross margin</summary>
      <label>
        Markup on cost (%)
        <input
          type="number" step="0.01" inputMode="decimal"
          min="0"
          value={rate}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button
        type="button"
        disabled={!(+cost > 0) || !rate || +rate < 0}
        onClick={() => set((cost * (1 + rate / 100)).toFixed(2))}
      >
        Calculate selling price
      </button>
      {cost !== "" && +price > 0 && (
        <p>
          Gross profit ₹{(price - cost).toFixed(2)} · Margin{" "}
          {(((price - cost) * 100) / price).toFixed(1)}%
        </p>
      )}
    </details>
  );
}
