import React from "react";
import { Search, SlidersHorizontal, X, CheckSquare, Layers3 } from "lucide-react";
import { labels } from "./batch";

export {filterProducts} from "./productFilters.mjs";
export default function ProductFilters({products,filtered,query,setQuery,filters,setFilters,archived,selected,onToggleMatching,onSelectAll,onClear,onEdit}) {
  const active = products.filter(p=>(p.status==="archived")===archived);
  const matching = filtered.filter(p=>!p.isDemo && p.status!=="archived");
  const total = active.filter(p=>!p.isDemo&&p.status!=="archived").length;
  const inView = matching.filter(p=>selected.has(String(p._id))).length;
  const allMatching=matching.length>0&&inView===matching.length;
  const changed=Boolean(query||Object.values(filters).some(Boolean));
  function update(key,value){setFilters({...filters,[key]:value});}
  return <section className="kc-product-filters" aria-label="Product catalogue filters">
    <div className="kc-filter-header"><div><SlidersHorizontal size={17}/><strong>Filter catalogue</strong></div><button className="kc-filter-reset" disabled={!changed} onClick={()=>{setQuery("");setFilters({})}}>Reset filters</button></div>
    <div className="kc-filter-search"><Search size={17}/><input type="search" aria-label="Search products" placeholder="Name, SKU, garment, fabric or colour" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" aria-label="Clear search" onClick={()=>setQuery("")}><X size={16}/></button>}</div>
    <div className="kc-filter-grid">
      <label>Collection<select value={filters.collection||""} onChange={e=>update("collection",e.target.value)}><option value="">All collections</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>Garment type<select value={filters.category||""} onChange={e=>update("category",e.target.value)}><option value="">All garments</option>{[...new Set(active.map(p=>p.category).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label>
      {!archived&&<label>Visibility<select value={filters.status||""} onChange={e=>update("status",e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option></select></label>}
      <label>Stock<select value={filters.availability||""} onChange={e=>update("availability",e.target.value)}><option value="">All stock levels</option><option value="in-stock">In stock</option><option value="zero">Zero stock · On demand</option></select></label>
      <label>Channel<select value={filters.channel||""} onChange={e=>update("channel",e.target.value)}><option value="">All channels</option><option value="online">Online enabled</option><option value="showroom">Showroom enabled</option><option value="both">Both enabled</option></select></label>
    </div>
    <div className="kc-filter-results"><span role="status">{filtered.length} of {active.length} products</span>{!archived&&<div className="kc-select-actions">
      <button type="button" disabled={!matching.length} onClick={onToggleMatching}><CheckSquare size={15}/>{allMatching?"Deselect matching":"Select matching"} · {matching.length}</button>
      {total!==matching.length&&<button type="button" disabled={!total} onClick={onSelectAll}>Select all {total}</button>}
    </div>}</div>
    {!archived&&selected.size>0&&<div className="kc-selection-bar"><div><strong>{selected.size} selected</strong>{selected.size>inView&&<small>{selected.size-inView} outside current filters</small>}</div><button type="button" onClick={onClear}>Clear selection</button><button type="button" className="kc-selection-edit" onClick={onEdit}><Layers3 size={16}/> Bulk edit</button></div>}
  </section>;
}
