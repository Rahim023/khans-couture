import React, { useEffect, useState } from "react";
import OrderInvoice from "../components/OrderInvoice";
import Invoices from "../pos/Invoices";
const money = (n) =>
  n == null
    ? "—"
    : (n / 100).toLocaleString("en-IN", { currency: "INR", style: "currency" });
const day = (d) =>
  new Date(d).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
function status(r) {
  if (["cancelled", "returned"].includes(r.status?.toLowerCase()))
    return r.status.toLowerCase();
  return r.due == null ? "unknown" : r.due > 0 ? "outstanding" : "paid";
}
export default function Register({ sales = false, ...props }) {
  const [mode, view] = useState(
    sales && (props.initial?.id || props.initial?.search) ? "pos" : "all",
  );
  const [rows, set] = useState([]),
    [error, fail] = useState(""),
    [filters, filter] = useState({}),
    [page, move] = useState(0);
  useEffect(() => {
    if (mode.startsWith("pos")) return;
    let n = 0;
    async function load() {
      const ticket = ++n;
      try {
        const data = await props
          .request("/pos/invoices", { cache: "no-store" })
          .then((r) => r.json());
        if (ticket === n) {
          set(data);
          fail("");
        }
      } catch (e) {
        if (ticket === n) fail(e.message);
      }
    }
    load();
    window.addEventListener("kc-desk-update", load);
    return () => {
      n++;
      window.removeEventListener("kc-desk-update", load);
    };
  }, [mode]);
  function field(key) {
    return {
      value: filters[key] || "",
      onChange: (e) => {
        filter({ ...filters, [key]: e.target.value });
        move(0);
      },
    };
  }
  const list = rows.filter(
    (r) =>
      (!sales || r.source === "showroom") &&
      (!filters.channel || filters.channel === r.source) &&
      (!filters.kind || filters.kind === r.kind) &&
      (!filters.status || filters.status === status(r)) &&
      (!filters.from || day(r.date) >= filters.from) &&
      (!filters.to || day(r.date) <= filters.to) &&
      [r.number, r.name, r.orderId, r.customerId, r.phone]
        .join(" ")
        .toLowerCase()
        .includes(filters.search?.trim().toLowerCase() || ""),
  );
  const headings = [
    "Invoice",
    "Customer",
    "Channel",
    "Total",
    "Due",
    "Actions",
  ];
  return (
    <>
      {sales && (
        <div className="kc-switch">
          <button aria-pressed={mode === "all"} onClick={() => view("all")}>
            All showroom sales
          </button>
          <button
            aria-pressed={mode.startsWith("pos")}
            onClick={() => view("pos")}
          >
            POS register & returns
          </button>
        </div>
      )}
      {mode.startsWith("pos") ? (
        <Invoices
          {...props}
          initial={
            mode.startsWith("pos:") ? { id: mode.slice(4) } : props.initial
          }
        />
      ) : (
        <section className="kc-studio kc-ledger">
          <div className="kd-filters">
            {!sales && (
              <select aria-label="Channel" {...field("channel")}>
                <option value="">All channels</option>
                <option value="website">Website</option>
                <option value="showroom">Showroom</option>
              </select>
            )}
            <select aria-label="Type" {...field("kind")}>
              <option value="">All types</option>
              {[
                "POS",
                ...(sales ? [] : ["Stock", "On demand", "Mixed"]),
                "Custom",
                "Bridal",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select aria-label="Payment status" {...field("status")}>
              <option value="">All statuses</option>
              {["paid", "outstanding", "cancelled", "returned", "unknown"].map(
                (k) => (
                  <option key={k} value={k}>
                    {k[0].toUpperCase() + k.slice(1)}
                  </option>
                ),
              )}
            </select>
            <label>
              From
              <input type="date" {...field("from")} />
            </label>
            <label>
              To
              <input type="date" {...field("to")} />
            </label>
          </div>
          <input
            type="search"
            placeholder="Invoice, order or customer"
            aria-label="Search invoice records"
            {...field("search")}
          />
          {filters.from && filters.to && filters.from > filters.to ? (
            <p role="alert">Check the date range.</p>
          ) : (
            <p role="status">
              {error ||
                list.length +
                  (list.length === 1
                    ? " matching record"
                    : " matching records")}
            </p>
          )}
          <div className="st-scroll">
            <table>
              <thead>
                <tr>
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(page, page + 20).map((r) => (
                  <tr key={r.saleId || r.orderId}>
                    <td data-label="Invoice">
                      <strong>{r.number}</strong>
                      <small>{r.orderId}</small>
                      <small>{day(r.date)}</small>
                    </td>
                    <td data-label="Customer">
                      {r.name || "Walk-in"}
                      <small>{r.phone}</small>
                    </td>
                    <td data-label="Channel">
                      {r.source} · {r.kind}
                      <small>{status(r)}</small>
                    </td>
                    <td data-label="Total">{money(r.total)}</td>
                    <td data-label="Due">{money(r.due)}</td>
                    <td data-label="Actions">
                      {r.saleId ? (
                        <>
                          <OrderInvoice sale={r} recipient={r.phone} />
                          <button
                            onClick={() => {
                              if (sales) view("pos:" + r.saleId);
                              else props.go("sales", { id: r.saleId });
                            }}
                          >
                            Manage sale
                          </button>
                        </>
                      ) : (
                        <OrderInvoice
                          order={{
                            orderId: r.orderId,
                            invoiceNumber: r.number,
                            status: r.status,
                          }}
                          recipient={r.phone}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && !error && (
            <div className="desk-empty">
              No matching {sales ? "sales" : "invoices"}. Try another filter or
              date range.
            </div>
          )}
          {(page > 0 || list.length > 20) && (
            <footer>
              <button disabled={!page} onClick={() => move(page - 20)}>
                Previous
              </button>
              <button
                disabled={page + 20 >= list.length}
                onClick={() => move(page + 20)}
              >
                Next
              </button>
            </footer>
          )}
        </section>
      )}
    </>
  );
}
