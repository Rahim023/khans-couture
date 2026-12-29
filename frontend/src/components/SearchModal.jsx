import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { catalogue } from "../storefront/catalogue";

export default function SearchModal({ onClose, catalogueItems }) {
  const ref = useRef(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("Loading…");
  useEffect(() => {
    ref.current?.focus();
    // The homepage already loads the full public list. Null means still loading.
    if (catalogueItems !== undefined) {
      setItems(catalogueItems || []);
      setStatus(catalogueItems ? "" : "Loading…");
      return;
    }
    const controller = new AbortController();
    async function load() {
      try {
        const all = await catalogue(controller.signal);
        if (!controller.signal.aborted) {
          setItems(all);
          setStatus("");
        }
      } catch {
        if (!controller.signal.aborted)
          setStatus("Unable to load products. Try again later.");
      }
    }
    load();
    return () => {
      controller.abort();
    };
  }, [catalogueItems]);
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? items.filter((p) =>
        [p.title, p.name, p.category, p.productCode].some((s) =>
          String(s ?? "")
            .toLowerCase()
            .includes(needle),
        ),
      )
    : [];
  return (
    <div className="kc-search" role="search" aria-label="Search products">
      <div className="kc-search-field">
      <Search size={20} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        placeholder="Search by name, category or code"
        aria-label="Search products"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button type="button" aria-label="Close search" onClick={onClose}><X size={20} /></button>
      </div>
      {(status || needle) && <div className="kc-search-results"><p role="status">
        {status || (needle && !matches.length ? "No results found." : "")}
      </p>
      {matches.slice(0, 8).map((p) => (
        <Link
          key={p._id}
          onClick={onClose}
          to={"/product/" + encodeURIComponent(p._id)}
        >
          {p.isDemo && "Demo · "}{p.title || p.name}
        </Link>
      ))}</div>}
    </div>
  );
}
