import React, { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "../services/api";
import "./intake.css";

const collectionNames = {
  bridals: "Bridal",
  "ready-to-wear": "Ready to wear",
  "luxury-pret": "Luxury pret",
  unstitched: "Unstitched",
};
const numeric = (v) => {
  const raw = v && typeof v === "object" ? v.$numberInt ?? v.$numberLong ?? v.$numberDouble ?? v.$numberDecimal : v;
  return typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
};
const collectionName = (v) => typeof v === "string" && Object.hasOwn(collectionNames, v) ? collectionNames[v] : "Check collection";

export default function JsonImport({ refresh }) {
  const [rows, setRows] = useState([]);
  const [file, setFile] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const done = rows.filter(r => r.result).length;
  const failed = rows.filter(r => r.error).length;

  async function choose(event) {
    const selected = event.target.files?.[0];
    if (!selected || running.current) return;
    setError("");
    setFile(selected.name);
    setRows([]);
    try {
      if (selected.size > 5 * 1024 * 1024) throw Error("Choose a JSON file smaller than 5 MB.");
      const value = JSON.parse(await selected.text());
      const products = Array.isArray(value) ? value : value?.products;
      if (!Array.isArray(products) || !products.length || products.length > 200)
        throw Error("Include an array of 1–200 products.");
      if (products.some(p => !p || typeof p !== "object" || Array.isArray(p)))
        throw Error("Each entry must be a product object.");
      if (mounted.current) setRows(products.map(product => ({ product })));
    } catch (e) {
      if (mounted.current) setError(e instanceof SyntaxError ? "Invalid JSON. Upload a valid .json file." : e.message);
    }
    event.target.value = "";
  }

  function update(i, patch) {
    if (mounted.current) setRows(previous => previous.map((row, index) => index === i ? { ...row, ...patch } : row));
  }

  async function upload() {
    if (running.current || !rows.length || done === rows.length) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      for (const [i, row] of rows.entries()) {
        if (!mounted.current) break;
        if (row.result) continue;
        update(i, { active: true, error: "" });
        try {
          // One product per request; the server assigns the next collection code.
          const { data } = await api.post("/admin/intake/json", { product: row.product }, { timeout: 120000 });
          update(i, { active: false, result: data });
        } catch (e) {
          update(i, { active: false, error: e.response?.data?.message || "Unable to confirm import. Retry the same file." });
          // Avoid sending the rest if the session is no longer authorized.
          if ([401, 403].includes(e.response?.status)) {
            if (mounted.current) setError("Your session needs attention. Sign in again and retry this file.");
            break;
          }
        }
      }
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
      refresh?.();
    }
  }

  return (
    <section className="bi">
      <div className="bi-card space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <FileSpreadsheet size={25} aria-hidden="true" />
          <div>
            <h2 className="text-xl font-semibold">Import products from JSON</h2>
            <p className="text-sm text-[#76695c]">Create catalogue drafts and their opening inventory SKUs together.</p>
          </div>
        </div>
        <p className="text-sm">Use a JSON array exported from your product catalogue, with existing Cloudinary product images. All entries are saved as drafts. Product codes in the file are ignored; the next available code is assigned using your collection settings.</p>
        <p className="text-sm">Missing selling prices and quantities default to zero. For positive stock, include the actual cost and selling price. Existing source products are not overwritten.</p>
        <label className="block rounded-xl border border-dashed border-[#d9d0c2] p-4">
          <span className="block pb-2 text-sm font-semibold">Choose JSON file</span>
          <input type="file" accept=".json,application/json" disabled={busy} onChange={choose} className="max-w-full text-sm" />
          {file && <span className="block pt-2 text-sm text-[#76695c]">{file}</span>}
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {rows.length > 0 && <>
          <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
            <strong>{done} of {rows.length} drafts imported</strong>
            {!!failed && <span className="text-sm text-red-700">{failed} need attention</span>}
          </div>
          <progress className="w-full accent-[#650f22]" max={rows.length} value={done} aria-label="Import progress" />
          <div className="overflow-x-auto rounded-xl border border-[#e4dbce]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f6f1e8]"><tr>
                {["Product", "Collection", "Price (₹)", "Result / SKU"].map(heading => <th scope="col" className="px-3 py-3" key={heading}>{heading}</th>)}
              </tr></thead>
              <tbody>
                {rows.map(({ product, result, error: rowError, active }, i) => {
                  const price = numeric(product.price);
                  return <tr key={i} className="border-t border-[#e4dbce] align-top">
                    <td className="px-3 py-3 font-medium">{typeof product.title === "string" && product.title.length ? product.title : "Untitled product"}<span className="block text-xs font-normal text-[#76695c]">{Array.isArray(product.images) ? product.images.length : product.img ? 1 : 0} images</span></td>
                    <td className="px-3 py-3">{collectionName(product.collections?.[0])}</td>
                    <td className="px-3 py-3">{price > 0 ? price.toLocaleString("en-IN") : "Pending"}</td>
                    <td className="px-3 py-3">
                      {result ? <div className="text-green-800"><span className="flex items-center gap-1"><CheckCircle2 size={15}/> Draft saved</span><strong>{result.code}</strong>{result.skus?.length > 1 && <div className="text-xs">{result.skus.join(", ")}</div>}</div>
                        : rowError ? <div className="text-red-700"><span className="flex items-center gap-1"><AlertTriangle size={15}/> Not imported</span><span className="text-xs">{rowError}</span></div>
                        : active ? "Importing…" : "Ready"}
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="bi-btn main" onClick={upload} disabled={busy || done === rows.length}>
              {busy ? "Importing…" : done === rows.length ? "Import complete" : failed ? "Retry remaining products" : "Import as drafts"}
            </button>
            <span className="text-xs text-[#76695c]">Keep this tab open. Retrying the same entries reuses their saved import jobs.</span>
          </div>
        </>}
      </div>
    </section>
  );
}
