import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { catalogue } from "../storefront/catalogue";

export default function SearchModal({ onClose }) {
  const ref = useRef(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("Loading…");
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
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
      dialog.close();
    };
  }, []);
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
    <dialog
      aria-label="Search products"
      ref={ref}
      onCancel={onClose}
      className="kc-search"
    >
      <div className="flex items-center justify-between">
        <h2>Search products</h2>
        <button aria-label="Close search" onClick={onClose}>
          <X />
        </button>
      </div>
      <input
        autoFocus
        type="search"
        placeholder="Search by name, category or code"
        aria-label="Search products"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p role="status">
        {status || (needle && !matches.length ? "No results found." : "")}
      </p>
      {matches.map((p) => (
        <Link
          key={p._id}
          onClick={onClose}
          to={"/product/" + encodeURIComponent(p._id)}
        >
          {p.isDemo && "Demo · "}{p.title || p.name}
        </Link>
      ))}
    </dialog>
  );
}
