import Stock from "../intake/Stock";
import React, { useEffect, useState } from "react";
import { api } from "../services/api";

const input =
  "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";
const button =
  "rounded-lg bg-[#551927] px-5 py-2 text-white disabled:opacity-50";
export default function InventoryPanel({ initialProduct, products, mode, onChange, editProduct,archive }) {
  const [id, setId] = useState(initialProduct || "");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");
  const [rowId, setRowId] = useState("");
  const [action, setAction] = useState("purchase");
  const focus=React.useRef(null)
  useEffect(()=>{if(initialProduct)focus.current?.scrollIntoView({block:"start"})},[])
  function manage(p,b,a){
    setId(p._id);setNotice("");setAction(["opening","history"].includes(a)?"purchase":a)
    setRowId(a==="opening"?"":b.id||"")
    refresh()
    requestAnimationFrame(()=>focus.current?.scrollIntoView({behavior:"smooth",block:"start"}))
  }
  const chosen=products.find(p=>p._id===id)
  const canSell=chosen?.status!=="draft"&&chosen?.status!=="archived"&&chosen?.salesChannels?.showroom!==false
  const url = "/admin/inventory/" + encodeURIComponent(id);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api
      .get(url, { signal: controller.signal })
      .then(({ data }) => setResult(data))
      .catch(() => {
        if (!controller.signal.aborted)
          setNotice(
            "Cannot load inventory. Check the PostgreSQL connection and migrations.",
          );
      });
    return () => controller.abort();
  }, [url, version]);
  function refresh() {
    setResult(null);
    setVersion((v) => v + 1);
  }
  function refreshBulkStock(saved) {
    if (saved) {
      try { localStorage.setItem("kc-stock-change", String(Date.now())); }
      catch { /* Other tabs also refresh on focus and on a timer. */ }
    }
    refresh();
    onChange();
  }
  const selected = result?.rows.find((r) => r.id === rowId);
  async function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const data = Object.fromEntries(form);
    data.quantity = Number(data.quantity);
    data.requestId = crypto.randomUUID();
    if (selected) {
      data.id = selected.id;
      data.expected = selected.quantity;
    }
    setBusy(true);
    try {
      await api.post(url, data);
      try { localStorage.setItem("kc-stock-change", String(Date.now())); }
      catch { /* Other tabs also refresh on focus and on a timer. */ }
      setNotice("Movement recorded.");
      setRowId("");setAction("purchase");
      refresh();
      onChange();
    } catch (error) {
      setNotice(
        error.response?.data?.message ||
          "Check the history before retrying. Save could not be confirmed.",
      );
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-5 rounded-2xl border bg-white p-5 text-stone-800">
      <h2 className="font-serif text-2xl">Showroom inventory</h2>
      {mode === "mongo" ? (
        <p>
          MongoDB stock is active. Use the Products tab for current quantities.
          Enable setup mode to prepare PostgreSQL stock by SKU.
        </p>
      ) : !mode ? (
        <p>Inventory settings unavailable.</p>
      ) : (
        <>
          <p className="rounded-lg bg-amber-50 p-3 text-sm">
            {mode === "setup"
              ? "Setup mode. PostgreSQL entries are saved, but the shop still uses MongoDB quantities."
              : "Live mode. The shop shows on-hand stock minus reservations."}{" "}
            Record a sale only after it’s confirmed.
          </p>
          <Stock {...{products,manage,editProduct,archive,busy}} onStockChange={refreshBulkStock}/>
          <div ref={focus} style={{scrollMarginTop:90}}>
            {id&&<h2 className="font-serif text-2xl">{products.find(p=>p._id===id)?.title} · Stock and history</h2>}
          </div>
          {id && (
            <button
              className="underline"
              disabled={busy}
              onClick={() => {
                setNotice("");
                refresh();
              }}
            >
              Reload balances
            </button>
          )}
          <p role="status">{notice}</p>
          {result && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      {[
                        "SKU",
                        "Size",
                        "Colour",
                        "On hand",
                        "Reserved",
                        "Available",
                      ].map((t) => (
                        <th key={t} className="p-2">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr className="border-t" key={r.id}>
                        {[
                          r.sku,
                          r.size,
                          r.colour,
                          r.quantity,
                          r.reserved,
                          r.available,
                        ].map((v, i) => (
                          <td key={i} className="p-2">
                            {v ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form onSubmit={save} key={rowId + ":" + version}>
                <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
                  <p className="md:col-span-2">Add stock increases the count. A return puts a piece back. Sale and damage remove units. Correction replaces the total on hand. {!canSell&&"Showroom sales are disabled for this product."}</p>
                  <label>
                    Stock item
                    <select
                      className={input}
                      value={rowId}
                      onChange={(e) => {
                        setRowId(e.target.value);
                        setAction("purchase");
                        setNotice("");
                      }}
                    >
                      <option value="">Create SKU and opening balance</option>
                      {result.rows.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.sku}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selected ? (
                    <label>
                      Movement
                      <select
                        className={input}
                        name="type"
                        value={action}
                        onChange={(e) => setAction(e.target.value)}
                      >
                        {[
                          "purchase",
                          "sale",
                          "return",
                          "damage",
                          "correction",
                        ].filter(a=>a!=="sale"||canSell).map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <input type="hidden" name="type" value="opening" />
                      <label>
                        Unique SKU
                        <input
                          className={input}
                          name="sku"
                          placeholder="KC-001-M-WINE"
                          maxLength={64}
                          required
                        />
                      </label>
                      <label>
                        Size (if applicable)
                        <input className={input} name="size" maxLength={40} />
                      </label>
                      <label>
                        Colour (if applicable)
                        <input className={input} name="colour" maxLength={60} />
                      </label>
                    </>
                  )}
                  <label>
                    {!selected
                      ? "Opening count"
                      : action === "correction"
                        ? "Corrected total on hand"
                        : chosen?.sellingUnit==="metre" ? "Length (m)" : "Number of units"}
                    <input
                      className={input}
                      type="number"
                      name="quantity"
                      step={chosen?.sellingUnit==="metre" ? .01 : 1}
                      min={selected && action !== "correction" ? (chosen?.sellingUnit==="metre"?.01:1) : 0}
                      max="999999999"
                      required
                    />
                  </label>
                  <label>
                    Reason or receipt number
                    <input
                      className={input}
                      name="reason"
                      maxLength={180}
                      required
                    />
                  </label>
                  <button className={button}>
                    {busy
                      ? "Saving…"
                      : selected
                        ? "Record movement"
                        : "Create SKU"}
                  </button>
                </fieldset>
              </form>
              <h3 className="font-semibold">Last 15 movements</h3>
              {result.history.map((row, i) => (
                <p className="border-t py-2 text-sm" key={i}>
                  {new Date(row.createdAt).toLocaleString()} · {row.sku} ·{" "}
                  {row.type} · {Number(row.quantity)} · {row.reason}
                </p>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
