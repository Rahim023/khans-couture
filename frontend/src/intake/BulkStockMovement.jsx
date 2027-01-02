import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Layers3, X } from "lucide-react";
import { api } from "../services/api";
import { buildStockPreview, canSellStock, movementLabels, stockBatchPayload } from "./stockMovements.mjs";

export default function BulkStockMovement({ targets, onClose, onDone, onRefresh }) {
  const [type,setType] = useState("purchase"), [reason,setReason] = useState("");
  const [common,setCommon] = useState(""), [overrides,setOverrides] = useState({});
  const [step,setStep] = useState("edit"), [preview,setPreview] = useState([]);
  const [error,setError] = useState(""), [busy,setBusy] = useState(false);
  const dialog = useRef(null), pending = useRef(false), payload = useRef(null);
  const canSell = targets.every(({p}) => canSellStock(p));
  const mixed = targets.some(({p})=>p.sellingUnit==="metre") && targets.some(({p})=>p.sellingUnit!=="metre");
  const metreOnly = targets.every(({p})=>p.sellingUnit==="metre");
  useEffect(()=>{
    const el = dialog.current;
    el.showModal();
    return ()=>{if(el.open)el.close()};
  },[]);
  function review(e) {
    e.preventDefault();
    try {
      const rows = buildStockPreview(targets,type,reason,common,overrides);
      setPreview(rows);
      payload.current = stockBatchPayload(rows,type,reason,()=>crypto.randomUUID());
      setError("");setStep("review");
      dialog.current?.scrollTo({top:0});
    } catch (e) {setError(e.message);}
  }
  async function apply() {
    if (pending.current) return;
    pending.current=true;setBusy(true);setError("");
    try {
      const {data} = await api.post("/admin/inventory/bulk-movement", payload.current);
      if (!Array.isArray(data.results) || data.results.length!==targets.length ||
          new Set(data.results.map(r=>r.id)).size!==targets.length ||
          !targets.every(({b})=>data.results.some(r=>r.id===b.id)))
        throw Error("Unexpected response. Check stock history before retrying.");
      setStep("result");
      onDone();
    } catch (e) {
      const info = e.response?.data;
      const failed = targets.find(({b})=>b.id===info?.rowId);
      const message = info?.message || "Save could not be confirmed. Check movement history before retrying.";
      setError((failed ? (failed.b.sku || failed.p.title)+": " : "")+message);
      setStep("error");
      onRefresh();
    } finally { pending.current=false;setBusy(false);dialog.current?.scrollTo({top:0}); }
  }
  return <dialog ref={dialog} aria-label="Bulk edit inventory" className="kb-dialog kb-stock-dialog"
    onCancel={e=>{e.preventDefault();if(!pending.current)onClose()}}
    onClick={e=>{if(e.target===dialog.current&&!pending.current)onClose()}}>
    <div className="kb-inner">
      <header className="kb-header">
        <div><div className="kb-icon"><Layers3 size={20}/></div><h2>Bulk edit stock</h2><p>{targets.length} selected stock {targets.length===1?"line":"lines"} · Existing SKUs only</p></div>
        <button type="button" aria-label="Close bulk stock editor" className="kb-close" disabled={busy} onClick={onClose}><X size={21}/></button>
      </header>
      {step==="edit"&&<form onSubmit={review}>
        <p className="kb-explanation">Choose a movement for the selected SKUs. Set a shared quantity or override the amount for individual stock lines. All changes are saved together with movement history.</p>
        <div className="kb-fields">
          <section className="kb-field active"><label className="kb-toggle" htmlFor="kb-stock-type">Movement</label><div className="kb-control"><select id="kb-stock-type" value={type} onChange={e=>{setType(e.target.value);setError("")}}>{Object.entries(movementLabels).filter(([key])=>key!=="sale"||canSell).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div></section>
          <section className="kb-field active"><label className="kb-toggle" htmlFor="kb-stock-common">{type==="correction"?"Shared new on-hand count":"Shared quantity"}{mixed?" (per SKU)":metreOnly?" (m)":" (pcs)"}</label><div className="kb-control"><input id="kb-stock-common" type="number" min={type==="correction"?0:metreOnly ? .01 : 1} max="999999999" step={metreOnly?".01":"1"} placeholder="Enter quantity" value={common} onChange={e=>setCommon(e.target.value)}/><button type="button" className="kb-stock-reset" disabled={!Object.keys(overrides).length} onClick={()=>setOverrides({})}>Use shared quantity for all</button></div></section>
          <section className="kb-field active kb-stock-reason"><label className="kb-toggle" htmlFor="kb-stock-reason">Reason or receipt number</label><div className="kb-control"><input id="kb-stock-reason" maxLength={180} required value={reason} onChange={e=>setReason(e.target.value)} placeholder="e.g. Stock received from workshop" /></div></section>
        </div>
        {type==="sale"&&<p className="kb-explanation">This records stock deductions only, not payments or invoices. Use POS for actual showroom sales.</p>}
        {!canSell&&<p className="kb-explanation">Stock sale is unavailable because one or more selected products cannot be sold in the showroom.</p>}
        {mixed&&<p className="kb-explanation">This selection contains pieces and metres. Each quantity uses its SKU's own unit; use individual overrides for fractional metres.</p>}
        <div className="kb-stock-list" aria-label="Selected stock lines">
          {targets.map(({p,b})=><div className="kb-stock-entry" key={b.id}>
            <div><strong>{p.title}</strong><small>{b.sku} · {b.quantity} {p.sellingUnit==="metre"?"m":"pcs"} on hand · {b.reserved} reserved</small></div>
            <label>{type==="correction"?"New count":"Quantity"} ({p.sellingUnit==="metre"?"m":"pcs"})<input type="number" min={type==="correction"?0:p.sellingUnit==="metre" ? .01 : 1}
              max="999999999" step={p.sellingUnit==="metre"?".01":"1"} aria-label={"Quantity for "+b.sku} placeholder={common||"Quantity"} value={overrides[b.id]??""}
              onChange={e=>setOverrides(old=>{const next={...old};if(e.target.value==="")delete next[b.id];else next[b.id]=e.target.value;return next})}/></label>
          </div>)}
        </div>
        {error&&<p role="alert" className="kb-error">{error}</p>}
        <footer className="kb-footer"><button type="button" className="kb-button" onClick={onClose}>Cancel</button><button className="kb-button primary">Review movements</button></footer>
      </form>}
      {step==="review"&&<>
        <dl className="kb-review"><div><dt>Movement</dt><dd>{movementLabels[type]}</dd></div><div><dt>Reason</dt><dd>{reason.trim()}</dd></div></dl>
        <p className="kb-explanation">Review the new on-hand and available count for every selected SKU. If any stock line is invalid or has changed, the entire batch will be rejected.</p>
        <div className="kb-stock-list" aria-label="Stock movement preview">
          {preview.map(row=><div className="kb-stock-entry" key={row.id}>
            <div><strong>{row.title}</strong><small>{row.sku} · {row.reserved} {row.unit} reserved</small></div>
            <div className="kb-stock-count"><strong>{row.expected} → {row.next} {row.unit}</strong><small>{Math.round((row.next-row.reserved)*100)/100} available after</small></div>
          </div>)}
        </div>
        {busy&&<p role="status" className="kb-explanation">Recording {targets.length} stock movements…</p>}
        <footer className="kb-footer"><button className="kb-button" disabled={busy} onClick={()=>setStep("edit")}>Back</button><button className="kb-button primary" disabled={busy} onClick={apply}>{busy?"Saving…":"Record "+targets.length+" movements"}</button></footer>
      </>}
      {step==="result"&&<><div role="status" className="kb-result"><CheckCircle2 size={24}/><div><strong>{targets.length} stock movements recorded</strong><p>Balances and movement history have been updated.</p></div></div><footer className="kb-footer"><button className="kb-button primary" onClick={onClose}>Done</button></footer></>}
      {step==="error"&&<><div className="kb-failed" role="alert"><div><AlertCircle size={20}/><span><strong>Bulk movement not confirmed</strong><small>{error}</small><small>Reload inventory and check history before making another attempt.</small></span></div></div><footer className="kb-footer"><button className="kb-button primary" onClick={onClose}>Close</button></footer></>}
    </div>
  </dialog>;
}
