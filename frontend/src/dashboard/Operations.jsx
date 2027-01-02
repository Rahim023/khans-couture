import {ask} from "../components/Confirm";
import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import "./operations.css";
const error = (e) =>
  e.response?.data?.message ||
  "Connection interrupted. Refresh to verify the latest status.";
const samples = {
  collection: [
    "The new edit has arrived",
    "A new season in thread",
    "Discover embroidered suits, rich textures and considered details, selected for the season ahead.",
    "Limited pieces",
  ],
  bridal: [
    "A personal bridal appointment",
    "Your bridal fitting",
    "Bring your inspiration to the atelier. We’ll help you choose the silhouette, embroidery and finishing details.",
    "By appointment",
  ],
  offer: [
    "Your private invitation to shop",
    "A private offer",
    "Explore selected pieces from our collection. Contact the showroom for availability and details.",
    "",
  ],
  invitation: [
    "Join us in Nawanshahr",
    "An afternoon at the showroom",
    "Come see the collection in person and meet the team behind the embroidery.",
    "",
  ],
  letter: [
    "A letter from the atelier",
    "Behind the embroidery",
    "Every piece begins with a conversation about fabric, colour and the occasion. Here’s what we’re working on this month.",
    "",
  ],
};
export function Newsletters() {
  const [data, set] = useState(),
    [draft, edit] = useState(),
    [selected, pick] = useState([]),
    [search, find] = useState(""),
    [preview, show] = useState(""),
    [busy, lock] = useState(false),
    [msg, say] = useState(""),
    [key, renew] = useState(() => crypto.randomUUID());
  function choose(d) {
    const [subject, title, message, detail] = samples[d.key];
    edit({
      template: d.key,
      subject,
      title,
      message,
      detail,
      image: "",
      cta: d.cta,
      path: d.path,
    });
    show("");
    renew(crypto.randomUUID());
  }
  async function load() {
    try {
      const { data: next } = await api.get("/newsletter/admin");
      set(next);
      if (!draft) choose(next.designs[0]);
      pick((old) =>
        old.filter((id) =>
          next.subscribers.some((s) => s.active && s._id === id),
        ),
      );
    } catch (e) {
      say(error(e));
    }
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (
      data?.campaigns.some(
        (c) => c.pending || c.sent + c.failed + c.skipped < c.total,
      )
    ) {
      const timer = setTimeout(load, 6000);
      return () => clearTimeout(timer);
    }
  }, [data]);
  async function action(fn) {
    if (busy) return;
    lock(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say(error(e));
    } finally {
      lock(false);
    }
  }
  if (!data || !draft) return <p>{msg || "Loading subscribers…"}</p>;
  const active = data.subscribers.filter((s) => s.active);
  const rows = data.subscribers.filter((s) =>
    s.email.includes(search.toLowerCase()),
  );
  const update = (ids) => {
    pick(ids);
    renew(crypto.randomUUID());
  };
  const toggle = (s) =>
    update(
      selected.includes(s._id)
        ? selected.filter((id) => id !== s._id)
        : [...selected, s._id],
    );
  async function send() {
    if (
      !(await ask(
        "Send this promotion to " +
          selected.length +
          " subscribers now? This cannot be undone.", "Send promotion", "Send newsletter?"
      ))
    )
      return;
    const { data } = await api.post("/newsletter/send", {
      ...draft,
      id: key,
      recipients: selected,
    });
    say(data.message);
    update([]);
    show("");
    await load();
  }
  return (
    <div className="kc-ops">
      <section>
        <small>KHAN’S COUTURE　 /　 CORRESPONDENCE</small>
        <h2>Compose a newsletter</h2>
        <fieldset disabled={busy}>
          <div className="ko-tiles">
            {data.designs.map((d) => (
              <button
                key={d.key}
                aria-pressed={draft.template === d.key}
                style={{ borderTop: "4px solid " + d.color }}
                onClick={async () => {
                  if (
                    d.key !== draft.template &&
                    await ask(
                      "This will replace your current draft.", "Load design", "Change design?"
                    )
                  )
                    choose(d);
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div className="ko-grid">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action(async () =>
                  show(
                    (await api.post("/newsletter/preview", draft)).data.html,
                  ),
                );
              }}
            >
              {[
                ["subject", "Subject", 120],
                ["title", "Headline", 90],
                ["message", "Message", 2400],
                [
                  "detail",
                  {
                    offer: "Offer or code",
                    invitation: "Date and time",
                    bridal: "Appointment details",
                  }[draft.template] || "Highlight (optional)",
                  120,
                ],
                ["image", "Cloudinary image URL (optional)", 1200],
                ["cta", "Button label", 44],
                ["path", "Website path, e.g. /bridals", 450],
              ].map(([k, label, max]) => {
                const Tag = k === "message" ? "textarea" : "input";
                return (
                  <label key={k}>
                    {label}
                    <Tag
                      value={draft[k]}
                      maxLength={max}
                      required={
                        k !== "image" &&
                        (k !== "detail" ||
                          ["offer", "invitation"].includes(draft.template))
                      }
                      onChange={(e) => {
                        edit({ ...draft, [k]: e.target.value });
                        show("");
                        renew(crypto.randomUUID());
                      }}
                    />
                  </label>
                );
              })}
              <button className="ko-primary">Preview email</button>
            </form>
            {preview ? (
              <iframe sandbox="" title="Email preview" srcDoc={preview} />
            ) : (
              <div className="ko-proof">
                <small>KHAN’S COUTURE</small>
                <h2>{draft.title}</h2>Choose Preview email to review the
                complete design.
              </div>
            )}
          </div>
        </fieldset>
      </section>
      <section>
        <h2>Subscribers · {active.length}</h2>
        <fieldset disabled={busy}>
          <input
            type="search"
            placeholder="Search by email"
            aria-label="Search by email"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <div className="ko-bar">
            <button onClick={() => update(active.map((s) => s._id))}>
              Select all ({active.length})
            </button>
            <button onClick={() => update([])}>Clear selection</button>
            <span>{selected.length} selected</span>
          </div>
          <div className="ko-list">
            {rows.map((s) => (
              <div className="ko-row" key={s._id}>
                <label>
                  <input
                    type="checkbox"
                    disabled={!s.active}
                    checked={selected.includes(s._id)}
                    onChange={() => toggle(s)}
                  />
                  {s.email}
                </label>
                {s.active ? (
                  <button
                    onClick={() =>
                      action(async () => {
                        if (!(await ask("Unsubscribe " + s.email + "?", "Unsubscribe", "Remove subscriber?")))
                          return;
                        await api.post("/newsletter/remove", { id: s._id });
                        await load();
                      })
                    }
                  >
                    Unsubscribe
                  </button>
                ) : (
                  <span>
                    {s.active === false ? "Unsubscribed" : "Awaiting consent"}
                  </span>
                )}
              </div>
            ))}
            {!rows.length && <p>No matching subscribers.</p>}
          </div>
          <button
            className="ko-primary"
            disabled={!preview || !selected.length}
            onClick={() => action(send)}
          >
            Send to {selected.length} selected
          </button>
          {!preview && <p>Preview your message before sending.</p>}
        </fieldset>
        <p role="status">{msg}</p>
      </section>
      <section>
        <h2>Recent campaigns</h2>
        <button onClick={load}>Refresh status</button>
        {data.campaigns.map((c) => (
          <div key={c._id} className="ko-row">
            <b>{c.subject}</b>
            <span>
              {c.sent} accepted · {c.pending} queued · {c.failed} failed ·{" "}
              {c.skipped} skipped ·{" "}
              {c.total - c.sent - c.pending - c.failed - c.skipped} unconfirmed
            </span>
            {c.failed > 0 && (
              <p>
                {data.subscribers
                  .filter((s) => c.failures?.includes(s._id))
                  .map((s) => s.email)
                  .join(", ")}
              </p>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
export function ResetPanel() {
  const [plan, set] = useState(),
    [scope, setScope] = useState("keep-products"),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  const preserve = (plan?.options?.scope || scope) === "keep-products";
  async function run(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (plan) form.reset();
    wait(true);
    say("");
    try {
      if (!plan) {
        const {data} = await api.post("/admin/test-reset/preview", {scope});
        const expectedPhrase=scope==="keep-products"?"RESET TEST DATA KEEP PRODUCTS":"DELETE ALL TEST DATA";
        // Netlify and Render can deploy separately. Never allow the old
        // full-reset API to be used through the new product-preserving UI.
        if(data.options?.scope!==scope || data.phrase!==expectedPhrase || !data.nonce || !data.counts ||
          (scope==="keep-products" && (!data.retained || !Array.isArray(data.stock)))){
          say("Reset API is not ready for the selected scope. Wait for the backend update before continuing. Nothing was deleted.");
          return;
        }
        set(data);
      } else {
        const { data } = await api.post("/admin/test-reset/apply", {
          ...values,
          nonce: plan.nonce,
        });
        set(null);
        say(data.message);
        setTimeout(() => location.reload(), 2500);
      }
    } catch (e) {
      say(error(e));
      set(null);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="kc-ops">
      <section>
        <h2>Reset test data</h2>
        <p>This permanently clears trading records, including any real sales and customers. Run only when every record being removed is test data. No backup is created automatically.</p>
        <fieldset disabled={busy || !!plan}>
          <label>
            Reset scope
            <select value={scope} onChange={e=>{setScope(e.target.value);say("");}}>
              <option value="keep-products">Reset transactions — keep products &amp; inventory</option>
              <option value="all">Full reset — also delete products &amp; inventory</option>
            </select>
          </label>
        </fieldset>
        <h3>Kept</h3>
        <p>Admin accounts, the walk-in placeholder, business settings, branding, website media, integrations, supplier purchases, newsletter subscriptions and opt-outs. Uploaded Cloudinary files stay in storage.</p>
        {preserve && <p><strong>Real products, photos, prices, costs, SKUs, variants, opening inventory, manual stock adjustments and product numbering remain.</strong> Current quantities remain unchanged; removed trading stock movements are consolidated into stock adjustments where needed.</p>}
        <h3>Deleted</h3>
        <p>{!preserve?"Products and inventory, ":""}Non-admin accounts, enquiries, orders, sales, payments, returns, invoices and links, reviews, bags and wishlists.</p>
        <h3>Numbering</h3>
        <p>{preserve?"Product and SKU sequences continue unchanged.":"Product numbering restarts."} Enquiry, order and invoice numbering restart. Customer numbering continues after retained IDs.</p>
        <form key={plan?.nonce || "preview"} onSubmit={run}>
          <fieldset disabled={busy}>
            {plan && (
              <>
                <h3>{plan.mongo} · {plan.postgres}</h3>
                <strong>{plan.admins} admins kept · Next customer {plan.next}</strong>
                {preserve && <><h3>Catalogue &amp; inventory kept</h3>
                  <div className="ko-list">
                    {Object.entries(plan.retained||{}).map(([k,v])=><div className="ko-row" key={k}>{k}<b>{v}</b></div>)}
                  </div>
                  <h3>Current stock retained</h3>
                  {plan.stock?.length ? <div className="ko-list">{plan.stock.map((r,i)=><div className="ko-row" key={r.sku+":"+i}><span>{r.sku}</span><b>{Number(r.quantity)} (unchanged)</b></div>)}</div>:<p>No linked sale or return stock movements. All stock quantities remain unchanged.</p>}
                </>}
                <h3>Records to delete</h3>
                <div className="ko-list">
                  {Object.entries(plan.counts).map(([k, v]) => (
                    <div className="ko-row" key={k}>{k}<b>{v}</b></div>
                  ))}
                </div>
                <label>
                  Type {plan.phrase}
                  <input name="phrase" required pattern={plan.phrase} autoComplete="off" />
                </label>
                <label>
                  Private reset code
                  <input type="password" name="code" required autoComplete="off" />
                </label>
                <button type="button" onClick={() => set(null)}>Cancel and keep everything</button>
              </>
            )}
            <button className="ko-primary">
              {busy ? "Checking…" : plan ? preserve ? "Reset transactions and preserve products" : "Permanently delete and reset" : "Preview affected records"}
            </button>
          </fieldset>
        </form>
        <p role="status">{msg}</p>
      </section>
    </div>
  );
}
