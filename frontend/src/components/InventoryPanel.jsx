import React, { useEffect, useState } from "react";
import { api } from "../services/api";

const input =
  "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";
const button =
  "rounded-lg bg-[#551927] px-5 py-2 text-white disabled:opacity-50";
export default function InventoryPanel({ products, mode, onChange }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");
  const [rowId, setRowId] = useState("");
  const [action, setAction] = useState("purchase");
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
      setNotice("Movement recorded.");
      setRowId("");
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
          <label className="block">
            Catalogue product
            <select
              className={input}
              disabled={busy}
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setRowId("");
                setResult(null);
                setNotice("");
              }}
            >
              <option value="">Choose a product</option>
              {products
                .filter((p) => !p.isDemo && p.status !== "archived")
                .map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title} · {p.productCode || p._id}
                  </option>
                ))}
            </select>
          </label>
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
                        ].map((a) => (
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
                        : "Number of units"}
                    <input
                      className={input}
                      type="number"
                      name="quantity"
                      min={selected && action !== "correction" ? 1 : 0}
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
