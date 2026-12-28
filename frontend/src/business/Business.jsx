import React, { useState, useEffect } from "react";
import {
  Store,
  ShoppingBag,
  Boxes,
  ReceiptText,
  Globe,
  Check,
} from "lucide-react";
import { defaults, setShop } from "./shop";
import PopupModal from "../components/PopupModal";
import { AnnouncementEditor } from "../storefront/Announcement";
import { Limits, useSettings } from "../intake/Settings";
import "./business.css";
const sections = [
  ["Profile", Store],
  ["Storefront", ShoppingBag],
  ["Inventory", Boxes],
  ["Billing", ReceiptText],
  ["Regional", Globe],
];
export default function Business({ request }) {
  const [section, select] = useState(0),
    [doc, set] = useState(null),
    [draft, update] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [saved, mark] = useState(false),
    [retry, again] = useState(0);
  const { cfg } = useSettings();
  const [discard, ask] = useState(false);
  const dirty = !!doc && JSON.stringify(doc.values) !== JSON.stringify(draft);
  useEffect(() => {
    const controller = new AbortController();
    request("/business-settings", { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        const values = { ...defaults, ...data.values };
        set({ ...data, values });
        update(values);
        setShop(values);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const change = (key, value) => {
    mark(false);
    update((prev) => ({ ...prev, [key]: value }));
  };
  function field(key, label, maxLength, type = "text", hint = "") {
    const props = {
      value: draft[key],
      maxLength,
      onChange: (e) => change(key, e.target.value),
      required: ["name", "address", "usd", "cad"].includes(key),
    };
    return (
      <label>
        {label}
        {type === "area" ? (
          <textarea rows={3} {...props} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === "number" ? 0.000001 : undefined}
            step="any"
          />
        )}
        {hint && <small>{hint}</small>}
      </label>
    );
  }
  async function submit(e) {
    e.preventDefault();
    if (busy || !dirty) return;
    wait(true);
    mark(false);
    try {
      const values = {
        ...draft,
        cad: Number(draft.cad),
        usd: Number(draft.usd),
      };
      const data = await request("/business-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values, revision: doc.revision }),
      }).then((r) => r.json());
      set(data);
      update(data.values);
      setShop(data.values, true);
      mark(true);
    } catch (e) {
      fail(e.message || "Review your connection and retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="bs-panel">
      <PopupModal
        isOpen={!!error}
        title={doc ? "Settings not saved" : "Cannot open settings"}
        message={error}
        tone="warning"
        closeModal={() => fail("")}
      />
      <PopupModal
        isOpen={discard}
        title="Discard unsaved changes?"
        message="Reloading discards edits across all business sections."
        actionLabel="Discard edits"
        onAction={() => {
          ask(false);
          mark(false);
          again((n) => n + 1);
        }}
        closeModal={() => ask(false)}
        tone="warning"
      />
      <p>Manage your showroom, storefront and billing preferences.</p>
      <nav aria-label="Settings sections">
        {sections.map(([name, Icon], i) => (
          <button
            key={name}
            aria-pressed={section === i}
            onClick={() => select(i)}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </nav>
      {!draft ? (
        <button onClick={() => again((n) => n + 1)}>Reload settings</button>
      ) : (
        <>
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {section === 0 && (
                <>
                  <div className="bs-logo">
                    <img
                      src={
                        /^https:\/\/res\.cloudinary\.com\//.test(draft.logo)
                          ? draft.logo
                          : "/kc/monogram.png"
                      }
                      onError={(e) => {
                        if (
                          e.currentTarget.getAttribute("src") !==
                          "/kc/monogram.png"
                        )
                          e.currentTarget.src = "/kc/monogram.png";
                      }}
                      alt="Store monogram"
                    />
                    <div>
                      <h3>{draft.name}</h3>
                      <p>{draft.address}</p>
                    </div>
                  </div>
                  <div className="bs-grid">
                    {field("name", "Business name", 42)}
                    {field(
                      "logo",
                      "Storefront logo · Cloudinary image URL",
                      500,
                      "url",
                      "Leave blank for the original KC monogram.",
                    )}
                    {field(
                      "phone",
                      "Public phone",
                      22,
                      "tel",
                      "Include country code.",
                    )}
                    {field("email", "Contact email", 120, "email")}
                    {field("address", "Showroom address", 160, "area")}
                    {field("mapsUrl", "Google Maps link", 2048, "url", "Paste the showroom’s Google Maps share link. Leave blank to hide Visit our store.")}
          {field("hours", "Opening hours", 100, "area")}
                  </div>
                </>
              )}
              {section === 1 && (
                <>
                  <h3>Social & contact links</h3>
                  <div className="bs-grid">
                    {field(
                      "whatsapp",
                      "WhatsApp number",
                      22,
                      "tel",
                      "Include country code. Leave blank to disable requests.",
                    )}
                    {field("instagram", "Instagram profile", 250, "url")}
                    {field("facebook", "Facebook page", 250, "url")}
                  </div>
                  <h3>Featured pieces</h3>
                  <p>Optional. Enter product codes separated by commas to place these pieces first. Best sellers use recent sales and marked products.</p>
                  <div className="bs-grid">
                    {field("handPieces","Hand embroidered",500)}
                    {field("weddingPieces","Wedding edit",500)}
                  </div>
                  <p>
                    Sold-out designs open a prefilled WhatsApp request.
                    Available designs keep their shopping and tailoring options.
                  </p>
                </>
              )}
              {section === 2 && (
                <p>
                  Collection defaults apply to new stock. Existing SKUs keep
                  their own thresholds. Edit individual balances in Inventory.
                </p>
              )}
              {section === 3 && (
                <>
                  <h3>Payment methods</h3>
                  <p>
                    For new sales and outstanding payments. Refunds retain all
                    original options.
                  </p>
                  <div className="bs-methods">
                    {defaults.methods.map((m) => (
                      <label key={m}>
                        <input
                          type="checkbox"
                          checked={draft.methods.includes(m)}
                          onChange={(e) =>
                            change(
                              "methods",
                              e.target.checked
                                ? [...draft.methods, m]
                                : draft.methods.filter((v) => v !== m),
                            )
                          }
                        />
                        {m}
                      </label>
                    ))}
                  </div>
                  <div className="bs-grid">
                    {field(
                      "terms",
                      "Terms on new POS invoices",
                      350,
                      "area",
                      "Previously issued invoices keep their original details.",
                    )}
                    {field(
                      "returns",
                      "Website return policy",
                      600,
                      "area",
                      "Leave blank to use your existing policy.",
                    )}
                  </div>
                </>
              )}
              {section === 4 && (
                <>
                  <h3>India · INR · Asia/Kolkata</h3>
                  <p>
                    Billing and business days stay in India. Enter the rupee
                    value of one foreign currency unit for storefront estimates
                    and WhatsApp messages.
                  </p>
                  <div className="bs-grid">
                    {field("cad", "₹ per Canadian dollar", 20, "number")}
                    {field("usd", "₹ per US dollar", 20, "number")}
                  </div>
                </>
              )}
            </fieldset>
            {(section !== 2 || dirty) && (
              <div className="bs-actions">
                <span role="status">
                  {saved ? (
                    <>
                      <Check size={16} /> Settings saved
                    </>
                  ) : dirty ? (
                    "Unsaved changes across sections"
                  ) : (
                    ""
                  )}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (dirty) ask(true);
                    else {
                      mark(false);
                      again((n) => n + 1);
                    }
                  }}
                >
                  Reload
                </button>
                <button className="bs-primary" disabled={!dirty || busy}>
                  {busy ? "Saving…" : "Save settings"}
                </button>
              </div>
            )}
          </form>
          {section === 2 && cfg && (
            <div className="bi-settings">
              <Limits kind="thresholds" />
            </div>
          )}
          {section === 1 && (
            <div className="bs-banner">
              <h3>Announcement</h3>
              <p>Save your announcement separately below.</p>
              <AnnouncementEditor />
            </div>
          )}
        </>
      )}
    </section>
  );
}
