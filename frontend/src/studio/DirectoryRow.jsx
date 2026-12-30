import React, { useState, useRef, useEffect } from "react";
import { MoreHorizontal, X } from "lucide-react";

function phone(value) {
  const n = String(value || "").replace(/\D/g, "");
  if (!n) return "—";
  if (/^1\d{10}$/.test(n))
    return "+1 " + n.slice(1, 4) + " " + n.slice(4, 7) + " " + n.slice(7);
  if (/^91\d{10}$/.test(n)) return "+91 " + n.slice(2, 7) + " " + n.slice(7);
  return "+" + n;
}
function code(r) {
  return r.legacy ? "Legacy POS" : r.customerId || "Legacy account";
}

export function DirectoryRow({ r, headers, open, review, go, money }) {
  const cell = (i) => ({ "data-label": headers[i] });
  return (
    <tr>
      <td {...cell(0)}>
        {r.legacy ? (
          <button onClick={() => review(r)}>Assign KC ID</button>
        ) : (
          <strong>{code(r)}</strong>
        )}
        {r.previousId && !/^POS-/i.test(r.previousId) && (
          <small>Formerly {r.previousId}</small>
        )}
      </td>
      <td {...cell(1)} className="kc-customer">
        {r.walkIn ? (
          r.name
        ) : (
          <button
            className="st-name"
            onClick={() => open({ person: r, profile: true })}
          >
            {r.name}
          </button>
        )}
        {r.email && <small title={r.email}>{r.email}</small>}
      </td>
      <td {...cell(2)}>
        {phone(r.phone)}
        {r.matches?.length > 0 && (
          <button className="kc-possible" onClick={() => review(r)}>
            Review match
          </button>
        )}
      </td>
      <td {...cell(3)}>
        <span className="kc-origin" data-web={r.source === "Website"}>
          {r.showroom ? "Website + Showroom" : r.source}
        </span>
      </td>
      <td {...cell(4)}>{r.walkIn ? "—" : r.sales + (r.delivered || 0)}</td>
      <td {...cell(5)}>
        {r.walkIn
          ? "—"
          : r.outstanding == null
            ? "Unverified"
            : money(r.outstanding)}
      </td>
      <td {...cell(6)}>
        {r.walkIn ? (
          <button onClick={() => go("sales", { search: "KC-WLK" })}>
            View sales
          </button>
        ) : (
          <button
            aria-label={"Actions for " + r.name}
            onClick={() => review(r)}
          >
            <MoreHorizontal size={18} />
          </button>
        )}
      </td>
    </tr>
  );
}

export function RecordActions({ r, open, go, save, error, busy, close }) {
  const ref = useRef(null);
  const [confirmed, confirm] = useState(false);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const others = r.matches || [];
  const local = r.source === "Showroom" ? r : others[0],
    web = r.source === "Website" ? r : others[0];
  const link =
    others.length === 1 &&
    local?.source === "Showroom" &&
    !local.mongoUserId &&
    web?.source === "Website" &&
    !web.id &&
    web.verified;
  const repair = (person, data) =>
    save("/customers/" + encodeURIComponent(person.key) + "/repair", {
      current: person.customerId,
      ...data,
    });
  return (
    <dialog
      className="kc-review"
      ref={ref}
      aria-label="Customer actions"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h3>{r.name}</h3>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="st-body">
        <small>
          {code(r)} · {phone(r.phone)} · {r.source}
        </small>
        <div className="kc-shortcuts">
          <button
            disabled={busy}
            onClick={() => open({ person: r, profile: true })}
          >
            View profile
          </button>
          <button disabled={busy} onClick={() => open({ person: r })}>
            New showroom order
          </button>
          <button
            disabled={busy}
            onClick={() => go("sales", { search: r.customerId })}
          >
            View sales
          </button>
        </div>
        {r.legacy && (
          <section>
            <h4>Legacy showroom number</h4>
            <p>
              Assign the next KC number. Sales, invoices and enquiries will stay
              attached to this record.
            </p>
            <button
              disabled={busy}
              onClick={() => repair(r, { action: "assign" })}
            >
              Assign next KC ID
            </button>
          </section>
        )}
        {!!others.length && (
          <section>
            <h4>Same phone number</h4>
            {[r, ...others].map((x) => (
              <p key={x.key}>
                <b>
                  {code(x)} · {x.name}
                </b>
                <small>
                  {x.source} · {x.email || "No email"} · {x.sales} POS sales
                </small>
              </p>
            ))}
            {link ? (
              <>
                <p>
                  Link both histories under {web.customerId}. The showroom
                  number will remain in the audit log. This connects purchases
                  and private notes to the website profile.
                </p>
                <label className="st-check">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => confirm(e.target.checked)}
                  />
                  I verified both records belong to the same person.
                </label>
                <button
                  className="st-main"
                  disabled={!confirmed || busy}
                  onClick={() =>
                    repair(local, {
                      action: "link",
                      confirmed,
                      webKey: web.key,
                      webCode: web.customerId,
                      phone: local.phone.replace(/\D/g, ""),
                    })
                  }
                >
                  Link records
                </button>
              </>
            ) : (
              <p>
                Keep these records separate until there is one verified website
                account without another showroom link and one showroom record.
              </p>
            )}
          </section>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
