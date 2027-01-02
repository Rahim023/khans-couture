import React, { useState } from "react";
import { useSettings } from "./Settings";
import { labels } from "./batch";
import { CheckSquare, Layers3 } from "lucide-react";
import BulkStockMovement from "./BulkStockMovement";
import { STOCK_BATCH_LIMIT } from "./stockMovements.mjs";
const money = (n) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
export default function Stock({
  products,
  manage,
  editProduct,
  archive,
  busy,
  onStockChange,
}) {
  const { cfg } = useSettings();
  const [query, search] = useState(""),
    [state, filter] = useState(""),
    [collection, choose] = useState(""),
    [page, jump] = useState(0),
    [channel, channelSet] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [bulkTargets, setBulkTargets] = useState(null);
  const real = products.filter((p) => !p.isDemo && p.status !== "archived");
  const rows = real.flatMap((p) =>
    (p.balances?.length ? p.balances : [{}]).map((b) => {
      const limit =
        p.lowStockThreshold ??
        (p.category?.toLowerCase() === "kurti"
          ? cfg?.thresholds.kurti
          : cfg?.thresholds[p.collections?.[0]]) ??
        0;
      const available = Number((b.quantity - b.reserved).toFixed(2));
      const status = !b.id
        ? "Missing SKU"
        : available <= 0
          ? "Sold out"
          : p.fulfillmentType !== "made-to-order" && available <= limit
            ? "Low stock"
            : "In stock";
      return { p, b, status, available };
    }),
  );
  const sum = (fn) => rows.reduce((n, r) => n + (r.b.id ? fn(r) : 0), 0);
  const sales = sum(({ p, b }) => b.quantity * p.price),
    cost = sum(({ p, b }) => b.quantity * p.cost),
    unknown = rows.filter(
      ({ p, b }) => b.quantity > 0 && p.cost == null,
    ).length;
  const data = rows.filter(
    ({ p, b, status }) =>
      (!collection || p.collections?.includes(collection)) &&
      (!state || status === state) &&
      (!channel || p.salesChannels?.[channel] !== false) &&
      [
        p.title,
        p.category,
        p.productCode,
        b.sku,
        b.colour,
        b.size,
        p.fabric?.top,
        p.embroidery?.type,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const selectable = rows.filter(({b})=>b.id);
  const matching = data.filter(({b})=>b.id);
  const selectedRows = selectable.filter(({b})=>selected.has(b.id));
  const inView = matching.filter(({b})=>selected.has(b.id)).length;
  function toggle(id) {
    setSelected(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next});
  }
  function toggleMatching() {
    setSelected(old=>{
      const next = new Set(old), all=matching.every(({b})=>next.has(b.id));
      for (const {b} of matching) {if(all)next.delete(b.id);else next.add(b.id)}
      return next;
    });
  }
  const index = Math.min(page, Math.max(0, Math.ceil(data.length / 20) - 1));
  return (
    <div className="bi">
      <div className="kc-totals">
        {Object.entries({
          "Catalogue products": real.length,
          "On hand": sum(({p,b}) => p.sellingUnit==="metre" ? 0 : b.quantity) + " pcs" +
            (rows.some(({p}) => p.sellingUnit==="metre") ? " · " + Number(sum(({p,b}) => p.sellingUnit==="metre" ? b.quantity : 0).toFixed(2)) + " m" : ""),
          "Low stock": rows.filter((r) => r.status === "Low stock").length,
          "Sold out": rows.filter((r) => r.status === "Sold out").length,
          "Inventory cost": money(cost),
          "Potential sales": money(sales),
          "Potential gross profit": unknown
            ? "Incomplete"
            : money(sales - cost),
        }).map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p>
        PostgreSQL balances for all non-archived products, including drafts.
        Values use on-hand units.{" "}
        {unknown > 0 && (
          <b>
            Cost excludes {unknown} stock lines with missing costs. Edit those
            products to calculate profit.
          </b>
        )}
      </p>
      <div className="kc-register-filter-head"><strong>Filter inventory</strong><button className="kc-filter-reset" disabled={!query&&!state&&!collection&&!channel} onClick={()=>{search("");filter("");choose("");channelSet("");jump(0)}}>Reset filters</button></div>
      <div className="bi-fields kc-admin-filterbar">
        <label className="kc-filter-field">Search<input type="search"
          aria-label="Search inventory"
          placeholder="Product, SKU, size or colour"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            jump(0);
          }}
        /></label>
        <label className="kc-filter-field">Stock status<select
          aria-label="Stock status"
          value={state}
          onChange={(e) => {
            filter(e.target.value);
            jump(0);
          }}
        >
          <option value="">All stock levels</option>
          {["In stock", "Low stock", "Sold out", "Missing SKU"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select></label>
        <label className="kc-filter-field">Collection<select
          aria-label="Inventory collection"
          value={collection}
          onChange={(e) => {
            choose(e.target.value);
            jump(0);
          }}
        >
          <option value="">All collections</option>
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select></label>
        <label className="kc-filter-field">Channel<select
          aria-label="Sales channel"
          value={channel}
          onChange={(e) => {
            channelSet(e.target.value);
            jump(0);
          }}
        >
          <option value="">Both channels</option>
          <option value="online">Online enabled</option>
          <option value="showroom">Showroom enabled</option>
        </select></label>
      </div>
      <div className="kc-filter-results">
        <span role="status">{data.length} stock lines · Available = on hand − reserved</span>
        <div className="kc-select-actions">
          <button type="button" disabled={busy||!matching.length} onClick={toggleMatching}><CheckSquare size={15}/>{matching.length&&inView===matching.length?"Deselect matching":"Select matching"} · {matching.length}</button>
          {matching.length!==selectable.length&&<button type="button" disabled={busy||!selectable.length} onClick={()=>setSelected(new Set(selectable.map(({b})=>b.id)))}>Select all {selectable.length}</button>}
        </div>
      </div>
      {!!selectedRows.length&&<div className="kc-selection-bar">
        <div><strong>{selectedRows.length} selected stock lines</strong>{selectedRows.length>inView&&<small>{selectedRows.length-inView} outside current filters</small>}
          {selectedRows.length>STOCK_BATCH_LIMIT&&<small>Select up to {STOCK_BATCH_LIMIT} stock lines per batch.</small>}</div>
        <button type="button" onClick={()=>setSelected(new Set())}>Clear selection</button>
        <button className="kc-selection-edit" type="button" disabled={busy||selectedRows.length>STOCK_BATCH_LIMIT} onClick={()=>setBulkTargets(selectedRows)}><Layers3 size={16}/> Bulk edit stock</button>
      </div>}
      {bulkTargets&&<BulkStockMovement targets={bulkTargets} onClose={()=>setBulkTargets(null)}
        onDone={()=>{setSelected(new Set());onStockChange(true)}} onRefresh={()=>{setSelected(new Set());onStockChange(false)}}/>}
      {data
        .slice(index * 20, index * 20 + 20)
        .map(({ p, b, status, available }) => (
          <div key={b.id || p._id} className="kc-stock kc-stock-selectable" data-selected={!!b.id&&selected.has(b.id)}>
            <div className="kc-stock-thumb">
              <input type="checkbox" aria-label={"Select stock "+(b.sku||p.title)} checked={!!b.id&&selected.has(b.id)} disabled={busy||!b.id}
                onChange={()=>toggle(b.id)} title={!b.id?"Create a SKU before selecting stock":undefined}/>
              {p.img ? <img src={p.img} alt="" loading="lazy"/> : <div className="kc-stock-placeholder"/>}
            </div>
            <div>
              <b>{p.title}</b>
              <small>
                {b.sku || p.productCode} · {p.status || "published"}
              </small>
              <small>{[b.size, b.colour].filter(Boolean).join(" / ")}</small>
            </div>
            <div>
              <b>{b.id ? available : "—"} available</b>
              <small>
                {b.quantity ?? "—"}{p.sellingUnit==="metre"?" m":""} on hand · {b.reserved ?? 0} reserved
              </small>
            </div>
            <span data-status={status}>{status}</span>
            <select
              aria-label={"Actions for " + (b.sku || p.title)}
              disabled={busy}
              value=""
              onChange={(e) => {
                const a = e.target.value;
                if (a === "edit") editProduct(p);
                else if (a === "archive") archive(p);
                else manage(p, b, a);
              }}
            >
              <option value="" disabled>
                Actions
              </option>
              <option value="history">View & history</option>
              <option value="edit">Edit product</option>
              <option value="opening">Create SKU</option>
              {b.id &&
                Object.entries({
                  purchase: "Add stock",
                  sale: "Record sale",
                  damage: "Record damage",
                  return: "Return",
                  correction: "Correct stock",
                })
                  .filter(
                    ([key]) =>
                      key !== "sale" ||
                      (p.status !== "draft" &&
                        p.salesChannels?.showroom !== false),
                  )
                  .map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
              <option value="archive">Archive product</option>
            </select>
          </div>
        ))}
      {data.length > 20 && (
        <div className="bi-line">
          <button disabled={!index} onClick={() => jump(index - 1)}>
            Previous
          </button>
          Page {index + 1} of {Math.ceil(data.length / 20)}
          <button
            disabled={(index + 1) * 20 >= data.length}
            onClick={() => jump(index + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
