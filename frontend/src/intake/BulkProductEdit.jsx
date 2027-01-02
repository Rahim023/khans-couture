import React, { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Layers3, X, AlertCircle } from "lucide-react";
import { Choice } from "./Settings";
import { labels } from "./batch";

const options = [
  ["price","Selling price (₹)","money"],
  ["cost","Cost price (₹)","money"],
  ["status","Visibility","select",[["draft","Draft"],["published","Published"]]],
  ["category","Garment type","choice","category"],
  ["collections","Collections · replace current","collections"],
  ["brand","Brand","text"],
  ["fabricTop","Top / main fabric","choice","fabric"],
  ["fabricBottom","Bottom fabric","choice","fabric"],
  ["fabricDupatta","Dupatta fabric","choice","fabric"],
  ["embroideryEnabled","Embroidery","select",[[true,"Yes"],[false,"No"]]],
  ["embroideryType","Embroidery type","choice","embroidery"],
  ["techniques","Embroidery techniques","list"],
  ["occasion","Occasions","list"],
  ["includedPieces","Included pieces","list"],
  ["careInstructions","Care instructions","list"],
  ["channel","Sales channels","select",[["both","Online & showroom"],["online","Online only"],["showroom","Showroom only"]]],
  ["lowStockThreshold","Low-stock threshold","threshold"],
  ["featured","Featured product","select",[[true,"Featured"],[false,"Not featured"]]],
];
const initial = ([, ,kind,choices]) => kind==="select" ? choices[0][0] : kind==="collections" ? [] : "";
const list = value => value.split(/[\n,]/).map(s=>s.trim()).filter(Boolean);
const display = (value) => Array.isArray(value) ? value.join(", ") || "Clear existing values" :
  value===null ? "Collection default" : value===true?"Yes":value===false?"No":String(value)||"Clear existing value";

export default function BulkProductEdit({ products, inventoryMode, request, onClose, onDone }) {
  const [enabled,setEnabled] = useState({});
  const [values,setValues] = useState({});
  const [step,setStep] = useState("edit");
  const [busy,setBusy] = useState(false);
  const [progress,setProgress] = useState(0);
  const [results,setResults] = useState([]);
  const [error,setError] = useState("");
  const ref = useRef(null);
  const fields = options.filter(([k])=>k!=="cost" || ["postgres","setup"].includes(inventoryMode));
  const chosen = fields.filter(([key])=>enabled[key]);
  const change = (key,value) => setValues(v=>({...v,[key]:value}));
  useEffect(()=>{
    const el = ref.current;
    el.showModal();
    return ()=>{if(el.open)el.close()};
  },[]);
  function toggle(field) {
    const [key] = field;
    setEnabled(old=>({...old,[key]:!old[key]}));
    if (!(key in values)) change(key,initial(field));
    setError("");
  }
  function makeChanges() {
    if (!chosen.length) throw Error("Select at least one field to change.");
    const changes = {};
    for (const [key,label,kind] of chosen) {
      const v = values[key];
      if (kind === "money") {
        if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(v)) || key==="cost" && Number(v)<=0)
          throw Error(label + ": enter a valid amount with up to two decimal places.");
        changes[key] = Number(v);
      } else if (kind==="threshold") {
        if (v!=="" && (!/^\d{1,5}$/.test(String(v)) || Number(v)>99999)) throw Error("Enter a whole-number threshold.");
        changes[key] = v===""?null:Number(v);
      } else if (kind==="list") {
        changes[key] = list(v);
      } else if (kind==="collections") {
        if (!v.length) throw Error("Select at least one collection.");
        changes[key] = v;
      } else {
        if (key==="category" && !String(v).trim()) throw Error("Enter a garment type.");
        changes[key] = v;
      }
    }
    if (changes.embroideryEnabled===false && (changes.embroideryType || changes.techniques?.length))
      throw Error("Enable embroidery before adding embroidery details.");
    if (changes.status==="published" && changes.price===0) throw Error("Set a positive selling price before publishing.");
    return changes;
  }
  function review(e) {
    e.preventDefault();
    try { makeChanges(); setError("");setStep("review"); }
    catch(e){setError(e.message);}
  }
  async function apply() {
    if(busy)return;
    setBusy(true);setError("");setProgress(0);
    const saved = [];
    try {
      const changes=makeChanges();
      // A single user action, chunked to keep the API responsive for large catalogues.
      for(let i=0;i<products.length;i+=40) {
        const batch=products.slice(i,i+40);
        try {
          const response=await request("/products/bulk-edit", {
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({ids:batch.map(p=>String(p._id)),changes}),
          });
          const body=await response.json();
          if (!Array.isArray(body.results)) throw Error("Unexpected response. Refresh to confirm the changes.");
          const records=new Map(body.results.map(r=>[String(r.id),r]));
          saved.push(...batch.map(p=>records.get(String(p._id))||{id:p._id,title:p.title,ok:false,message:"No result received. Refresh before retrying."}));
        } catch(e) {
          saved.push(...batch.map(p=>({id:p._id,title:p.title,ok:false,message:e.message||"Update not confirmed."})));
          if ([401,403].includes(e.status)) {
            saved.push(...products.slice(i+40).map(p=>({id:p._id,title:p.title,ok:false,message:"Not attempted. Sign in again."})));
            break;
          }
        }
        setProgress(Math.min(i+batch.length,products.length));
      }
      setResults(saved);setStep("result");
      onDone(saved);
    } catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  function renderField(field) {
    const [key,label,kind,choices]=field,v=values[key]??initial(field);
    if (kind==="choice") return <Choice kind={choices} name={label} value={v} set={x=>change(key,x)} add={false}/>;
    if (kind==="select") return <select aria-label={label} value={String(v)} onChange={e=>change(key,choices.find(([x])=>String(x)===e.target.value)?.[0])}>
      {choices.map(([x,t])=><option key={String(x)} value={String(x)}>{t}</option>)}
    </select>;
    if(kind==="collections") return <div className="kb-collections">{Object.entries(labels).map(([k,t])=><label key={k}><input type="checkbox" checked={v.includes(k)} onChange={()=>change(key,v.includes(k)?v.filter(x=>x!==k):[...v,k])}/>{t}</label>)}</div>;
    if(kind==="list") return <textarea aria-label={label} rows={3} value={v} onChange={e=>change(key,e.target.value)} placeholder="Separate entries with a comma or new line. Leave empty to clear."/>;
    return <input aria-label={label} type={kind==="money"||kind==="threshold"?"number":"text"} inputMode={kind==="money"?"decimal":kind==="threshold"?"numeric":undefined} min={kind==="money"||kind==="threshold"?0:undefined} step={kind==="money"?"0.01":kind==="threshold"?"1":undefined} value={v} onChange={e=>change(key,e.target.value)} placeholder={kind==="threshold"?"Collection default":kind==="money"?"0.00":"Leave blank to clear"}/>;
  }
  const failed=results.filter(r=>!r.ok),succeeded=results.length-failed.length;
  return <dialog ref={ref} className="kb-dialog" aria-label="Bulk edit products" onCancel={e=>{e.preventDefault();if(!busy)onClose()}} onClick={e=>{if(e.target===ref.current&&!busy)onClose()}}>
    <div className="kb-inner">
      <header className="kb-header"><div><div className="kb-icon"><Layers3 size={20}/></div><h2>Bulk edit products</h2><p>{products.length} selected · Only enabled fields are changed.</p></div><button type="button" className="kb-close" aria-label="Close bulk editor" disabled={busy} onClick={onClose}><X size={21}/></button></header>
      {step==="edit" && <form onSubmit={review}>
        <div className="kb-explanation">Choose the fields to apply to every selected piece. Unchecked fields, product names, images, SKUs and stock are preserved. Turning embroidery off also clears its type and techniques; entering embroidery details enables it.</div>
        <div className="kb-fields">{fields.map(field=>{
          const [key,label]=field;
          return <section className={"kb-field"+(enabled[key]?" active":"")} key={key}><label className="kb-toggle"><input type="checkbox" checked={!!enabled[key]} onChange={()=>toggle(field)}/><span>{label}</span>{enabled[key]&&<Check size={15}/>}</label>
            {enabled[key]&&<div className="kb-control">{renderField(field)}</div>}</section>
        })}</div>
        {error&&<p className="kb-error" role="alert">{error}</p>}
        <footer className="kb-footer"><button type="button" className="kb-button" onClick={onClose}>Cancel</button><button className="kb-button primary" disabled={!chosen.length}>Review {chosen.length||""} {chosen.length===1?"change":"changes"}</button></footer>
      </form>}
      {step==="review" && <>
        <div className="kb-explanation">Apply these values to {products.length} selected products. Publishing makes products visible on their enabled sales channels.</div>
        <dl className="kb-review">{chosen.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{display(makeChanges()[key])}</dd></div>)}</dl>
        {busy && <div className="kb-progress"><progress max={products.length} value={progress}/><p role="status">{progress} of {products.length} processed</p></div>}
        {error&&<p className="kb-error" role="alert">{error}</p>}
        <footer className="kb-footer"><button className="kb-button" disabled={busy} onClick={()=>setStep("edit")}>Back</button><button className="kb-button primary" disabled={busy} onClick={apply}>{busy?"Applying…":"Apply to "+products.length+" products"}</button></footer>
      </>}
      {step==="result" && <>
        <div className="kb-result" role="status"><CheckCircle2 size={24}/><div><strong>{succeeded} of {products.length} updated</strong><p>{failed.length?failed.length+" need attention. They remain selected in the catalogue.":"All selected products updated successfully."}</p></div></div>
        {!!failed.length&&<div className="kb-failed">{failed.map(row=><div key={row.id}><AlertCircle size={16}/><span><strong>{row.title}</strong><small>{row.message}</small></span></div>)}</div>}
        <footer className="kb-footer"><button className="kb-button primary" onClick={onClose}>Done</button></footer>
      </>}
    </div>
  </dialog>;
}
