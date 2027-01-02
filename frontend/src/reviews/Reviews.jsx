import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Star,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  PenLine,
} from "lucide-react";
import { api, publicApi } from "../services/api";
import {preparePhoto} from "./photo";
import PeekRating from "./PeekRating";
import "./reviews.css";

const labels = ["Poor", "Fair", "Good", "Great", "Superb"];
const nice = (s) => s[0].toUpperCase() + s.slice(1);
const message = (e) =>
  e.response?.data?.message || "Could not save. Refresh and try again.";
export function useRatings() {
  const [ratings, set] = useState(null);
  useEffect(() => {
    const c = new AbortController();
    function read() {
      publicApi
        .get("/reviews/summary", { signal: c.signal })
        .then(({ data }) => {
          const stats = new Map(data.map((row) => [row._id, row]));
          stats.verified = data.reduce((n, r) => n + r.verified, 0);
          stats.all = data.reduce(
            (a, r) => ({ count: a.count + r.count, sum: a.sum + r.sum }),
            { count: 0, sum: 0 },
          );
          set(stats);
        })
        .catch(() => {});
    }
    read();
    window.addEventListener("kc-reviews", read);
    return () => {
      c.abort();
      window.removeEventListener("kc-reviews", read);
    };
  }, []);
  return ratings;
}
export function Score({ stats }) {
  return stats?.count ? (
    <span className="kr-score">
      <Star size={15} fill="currentColor" />{" "}
      {(stats.sum / stats.count).toFixed(1)} <span>({stats.count})</span>
    </span>
  ) : null;
}
export function Editor({ row, productId, done, close }) {
  const [photo,setPhoto]=useState(row?.photo||"");
  const [processing, working]=useState(false);
  async function attach(e){
    const file=e.target.files?.[0];
    if(!file)return;
    e.target.value="";
    working(true);fail("");
    try{setPhoto(await preparePhoto(file))}catch(err){fail(err.message)}
    finally{working(false)}
  }
  const [rating, rate] = useState(row?.rating || 0),
    [body, write] = useState(row?.body || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function submit(e) {
    e.preventDefault();
    if(busy || processing)return;
    if (!rating || !body.trim())
      return fail("Select a rating and add a few words.");
    wait(true);
    try {
      await api.post("/reviews", {
        rating, photo,
        body,
        productId: row?.productId ?? productId,
        id: row?._id,
        revision: row?.revision,
      });
      done("Thank you. Your review is awaiting approval.");
    } catch (e) {
      fail(message(e));
      wait(false);
    }
  }
  return (
    <form className="kr-editor" onSubmit={submit}>
      <strong>
        {row
          ? "Edit your review of " + row.title
          : productId
            ? "How was this piece?"
            : "How was your boutique experience?"}
      </strong>
      <div className="kr-rate">
        <PeekRating
          value={rating}
          onChange={rate}
          labels={labels}
          activeColor="#b47c2d"
          idleColor="#ddd2bf"
          tipColor="#511927"
          size={32}
          lift={7}
          magnify={1.15}
          popScale={1.3}
          disabled={busy}
        />
        <span aria-live="polite">{labels[rating - 1]}</span>
      </div>
      <label>
        Your review
        <textarea
          rows="4"
          required
          maxLength={1200}
          value={body}
          onChange={(e) => write(e.target.value)}
          placeholder="Tell us about the fabric, fit or service…"
        />
      </label>
      <p>{body.length}/1200</p>
      <label className="kr-upload">
        {processing?"Preparing photo…":photo?"Replace product photo":"Add a product photo (optional)"}
        <input type="file" disabled={processing||busy} accept="image/jpeg,image/png,image/webp" onChange={attach}/>
        <span>JPG, PNG or WebP · up to 10 MB</span>
      </label>
      {photo && <div className="kr-actions"><img className="kr-preview" src={photo} alt="Product preview"/><button type="button" disabled={busy||processing} onClick={()=>setPhoto("")}>Remove photo</button></div>}
      <p>Your profile name, review and optional photo will be public after approval. Only share photos you have permission to post.</p>
      {row && (
        <p>Edits require reapproval and clear any previous boutique reply.</p>
      )}
      {error && (
        <p role="alert">
          {error} <Link to="/account#reviews">My reviews</Link>
        </p>
      )}
      <div className="kr-actions">
        <button className="kr-main" disabled={busy||processing}>
          {busy ? "Sending…" : "Submit for approval"}
        </button>
        <button type="button" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
function Manage({ row, admin, done, edit }) {
  const [reply, set] = useState(row.reply || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [deleting, ask] = useState(false);
  async function update(status) {
    wait(true);
    try {
      if (admin)
        await api.patch("/reviews/admin/" + row._id, {
          reply,
          status,
          revision: row.revision,
        });
      else await api.delete("/reviews/" + row._id);
      done(admin ? "Review updated." : "Review removed.");
    } catch (e) {
      fail(message(e));
      wait(false);
    }
  }
  return (
    <>
      {admin && (
        <label>
          Boutique reply
          <textarea
            rows="2"
            maxLength={600}
            value={reply}
            onChange={(e) => set(e.target.value)}
            placeholder="Optional public response"
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="kr-actions">
        {admin ? (
          <>
            <button
              className="kr-main"
              disabled={busy}
              onClick={() => update("published")}
            >
              {row.status === "published" ? "Save reply" : "Publish"}
            </button>
            {row.status !== "hidden" && (
              <button disabled={busy} onClick={() => update("hidden")}>
                Hide
              </button>
            )}
          </>
        ) : deleting ? (
          <>
            <span>Remove permanently?</span>
            <button disabled={busy} onClick={() => update()}>
              Confirm removal
            </button>
            <button onClick={() => ask(false)}>Cancel</button>
          </>
        ) : (
          <>
            <button onClick={edit}>Edit</button>
            <button onClick={() => ask(true)}>Remove</button>
          </>
        )}
      </div>
    </>
  );
}
export default function Reviews({
  mine = false,
  admin = false,
  productId = "",
  stats,
  orders = [],
}) {
  useEffect(() => {
    if (window.location.hash === "#reviews")
      document.getElementById("reviews")?.scrollIntoView();
  }, []);
  const [query, type]=useState(""),[search,find]=useState(""),[stars,rate]=useState(""),[photos,withPhotos]=useState(false);
  useEffect(()=>{
    if(!admin)return;
    const timer=setTimeout(()=>{find(query.trim());move(1)},300);
    return ()=>clearTimeout(timer);
  },[admin,query]);
  const [status, filter] = useState("pending"),
    [page, move] = useState(1),
    [version, reload] = useState(0),
    [data, set] = useState(null),
    [error, fail] = useState(false),
    [note, notify] = useState(""),
    [editor, open] = useState(null);
  const signed = !!localStorage.getItem("token");
  let staff;
  try {
    staff = JSON.parse(localStorage.getItem("user") || "null");
  } catch {}
  const customer = !signed || (!staff?.isAdmin && staff?.role !== "admin");
  const canWrite = !admin && customer && (mine || productId !== "");
  const products = new Map();
  if (mine)
    for (const o of orders)
      if (!o.custom && o.status === "Delivered")
        for (const i of o.items || [])
          if (i.productId) products.set(i.productId, i.title);
  useEffect(() => {
    const c = new AbortController();
    set(null);
    fail(false);
    (admin || mine ? api : publicApi)
      .get(admin ? "/reviews/admin" : mine ? "/reviews/mine" : "/reviews", {
        params: {
          page,
          status: admin ? status : undefined,
          ...(admin?{search,rating:stars,photos}:{}),
          productId: productId || undefined,
        },
        signal: c.signal,
      })
      .then(({ data: r }) => {
        if (!c.signal.aborted) {
          if (!Array.isArray(r?.items) || r.items.some(row => !row)) throw Error("Invalid reviews");
          if (page > 1 && page > r.pages) move(Math.max(1, r.pages));
          else set(r);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [admin, mine, productId, status, page, version, search, stars, photos]);
  function done(msg) {
    notify(msg);
    open(null);
    reload((v) => v + 1);
    window.dispatchEvent(new Event("kc-reviews"));
  }
  function begin(id) {
    const row = mine ? data?.items.find((x) => x.productId === id) : null;
    notify("");
    open({ id, row });
  }
  if (!admin && !mine && !productId && !data?.total && page === 1) return null;
  return (
    <section
      className={"kr " + (admin ? "kr-admin" : mine ? "kr-mine" : "kr-public")}
      id="reviews"
    >
      <div className="kr-head">
        <div>
          <small>
            {admin
              ? "Moderation"
              : mine
                ? "Your feedback"
                : productId
                  ? "Your experience"
                  : "Khan’s Couture"}
          </small>
          <h2>
            {mine
              ? "My reviews"
              : admin
                ? "Customer reviews"
                : productId
                  ? "Customer reviews"
                  : "Customer stories"}{" "}
            <Score stats={stats} />
          </h2>
        </div>
        {admin ? (
          <button
            aria-label="Refresh reviews"
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw size={17} />
          </button>
        ) : (
          canWrite &&
          !editor &&
          (signed ? (
            <button className="kr-main" onClick={() => begin(productId)}>
              <PenLine size={15} />{" "}
              {mine ? "Review the boutique" : "Write a review"}
            </button>
          ) : (
            <Link className="kr-main" to="/login" state={{reviewPath:window.location.pathname+"#reviews"}}><PenLine size={15}/>Sign in to write a review</Link>
          ))
        )}
      </div>
      {productId && !customer && <p>Admin view · Sign in with a customer account to write a review.</p>}
      {mine && canWrite && products.size > 0 && (
        <label>
          Review a delivered piece
          <select
            value={editor?.id || ""}
            onChange={(e) =>
              e.target.value ? begin(e.target.value) : open(null)
            }
          >
            <option value="">Choose a piece</option>
            {[...products].map(([id, title]) => (
              <option key={id} value={id}>
                {title || id}
              </option>
            ))}
          </select>
        </label>
      )}
      {admin && (
        <div className="kr-actions">
          {["pending", "published", "hidden"].map((s) => (
            <button
              key={s}
              aria-pressed={s === status}
              onClick={() => {
                filter(s);
                move(1);
                notify("");
              }}
            >
              {nice(s)}
            </button>
          ))}
        </div>
      )}
      {admin && <div className="kr-tools">
        <input type="search" aria-label="Search reviews" placeholder="Customer, piece or review…" value={query} maxLength={80} onChange={e=>type(e.target.value)}/>
        <label className="kc-filter-field">Rating<select aria-label="Filter ratings" value={stars} onChange={e=>{rate(e.target.value);move(1)}}>
          <option value="">All ratings</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} star{n===1?"":"s"}</option>)}
        </select></label>
        <label><input type="checkbox" checked={photos} onChange={e=>{withPhotos(e.target.checked);move(1)}}/> With photos</label>
        <button className="kc-filter-reset" disabled={!query&&!stars&&!photos} onClick={()=>{type("");rate("");withPhotos(false);move(1)}}>Reset filters</button><span>{data ? data.total+" "+status : "Loading…"}</span>
      </div>}
      {editor && (
        <Editor
          key={editor.id}
          row={editor.row}
          productId={editor.id}
          done={done}
          close={() => open(null)}
        />
      )}
      {note && (
        <p role="status">
          {note}{" "}
          {!admin && !mine && <Link to="/account#reviews">My reviews</Link>}
        </p>
      )}
      {error ? (
        <p role="alert">
          Unable to load reviews.{" "}
          <button onClick={() => reload((v) => v + 1)}>Try again</button>
        </p>
      ) : !data ? (
        <p role="status">Loading reviews…</p>
      ) : !data.total && editor ? null : !data.total ? (
        <p className={admin?"desk-empty":undefined}>
          {admin
            ? "No " + status + " reviews."
            : mine
              ? "Your submitted reviews will appear here."
              : customer ? "Be the first to share how this piece fits and feels." : "No customer reviews yet."}
        </p>
      ) : (
        <div className="kr-grid">
          {data.items.map((r) => (
            <article key={r._id + "-" + r.revision}>
              <div className="kr-meta">
                <span className="kr-stars" aria-label={r.rating + " out of 5"}>
                  {labels.map((s, i) => (
                    <Star
                      key={s}
                      size={16}
                      fill={i < r.rating ? "currentColor" : "none"}
                    />
                  ))}
                </span>
                {r.verified && (
                  <span>
                    <BadgeCheck size={15} /> Verified order
                  </span>
                )}
                {(mine || admin) && <b>{nice(r.status)}</b>}
              </div>
              {r.photo && <img loading="lazy" className="kr-photo" src={r.photo} alt={"Customer photo · "+r.title}/>}
              <h3>{r.author || "Customer"}</h3>
              {admin && r.productId && <Link to={"/product/"+encodeURIComponent(r.productId)}>View product ↗ </Link>}
              <span className="kr-piece">{r.title} · </span>
              <time>
                {new Date(r.createdAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </time>
              <p className="kr-text">{r.body}</p>
              {r.reply && !admin && (
                <blockquote>
                  <strong>Khan’s Couture</strong>
                  <p className="kr-text">{r.reply}</p>
                </blockquote>
              )}
              {(mine || admin) && (
                <Manage
                  row={r}
                  admin={admin}
                  done={done}
                  edit={() => {
                    open({ id: r.productId, row: r });
                    document.getElementById("reviews")?.scrollIntoView();
                  }}
                />
              )}
            </article>
          ))}
        </div>
      )}
      {data?.pages > 1 && (
        <div className="kr-actions">
          <button
            disabled={page === 1}
            aria-label="Previous reviews"
            onClick={() => move(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {page} / {data.pages}
          <button
            disabled={page >= data.pages}
            aria-label="Next reviews"
            onClick={() => move(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
