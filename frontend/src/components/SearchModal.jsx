import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { catalogue } from "../storefront/catalogue";
import { publicApi } from "../services/api";

export default function SearchModal({ onClose }) {
  const ref = useRef(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState({ query: "", items: [], status: "" });
  const needle = query.trim();
  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => {
    if (!needle) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await publicApi.get("/products/search", {
          params: { q: needle }, signal: controller.signal,
        });
        if (!controller.signal.aborted)
          setResult({ query: needle, items: Array.isArray(data) ? data : [], status: "" });
      } catch (error) {
        // A previous backend release may not yet have the search endpoint.
        if (error.response?.status === 404 && !controller.signal.aborted) {
          try {
            const items = (await catalogue(controller.signal)).filter(p =>
              [p.title, p.name, p.category, p.productCode].some(value =>
                String(value ?? "").toLowerCase().includes(needle.toLowerCase())
              )
            ).slice(0, 8);
            if (!controller.signal.aborted) setResult({ query: needle, items, status: "" });
            return;
          } catch {}
        }
        if (!controller.signal.aborted)
          setResult({ query: needle, items: [], status: "Unable to search. Try again." });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [needle]);
  const matches = needle && result.query === needle ? result.items : [];
  const status = needle ? (result.query === needle ? result.status : "Searching…") : "";
  return (
    <div className="kc-search" role="search" aria-label="Search products">
      <div className="kc-search-field">
      <Search size={20} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        maxLength={80}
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
