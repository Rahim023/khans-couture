import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { api } from "../services/api";
import { catalogue } from "../storefront/catalogue";
import { Editor } from "./Reviews";

function Write({ user }) {
  const [pieces, set] = useState([]),
    [product, choose] = useState(""),
    [selection, load] = useState(null),
    [message, notify] = useState(""),
    [attempt, retry] = useState(0),
    [offline, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    catalogue(c.signal)
      .then((rows) =>
        set(
          rows.filter(
            (p) =>
              p._id &&
              !p.isDemo &&
              p.salesChannels?.online !== false &&
              !["draft", "archived"].includes(p.status),
          ),
        ),
      )
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, []);
  useEffect(() => {
    const c = new AbortController();
    api
      .get("/reviews/mine", {
        params: { piece: product || "__boutique__" },
        signal: c.signal,
      })
      .then(({ data }) => {
        if (!c.signal.aborted) load({ product, row: data.items[0] });
      })
      .catch(() => {
        if (!c.signal.aborted) load({ product, error: true });
      });
    return () => c.abort();
  }, [product, attempt]);
  if (message)
    return (
      <div role="status">
        <h2>{message}</h2>
        <Link to="/account#reviews">View my reviews</Link>
      </div>
    );
  return (
    <>
      <p>
        Posting as <strong>{user.username}</strong>
      </p>
      <label>
        What are you reviewing?
        <select
          value={product}
          onChange={(e) => {
            choose(e.target.value);
            load(null);
          }}
        >
          <option value="">My boutique experience</option>
          {pieces.map((p) => (
            <option key={p._id} value={p._id}>
              {p.title} {p.productCode && "· " + p.productCode}
            </option>
          ))}
        </select>
      </label>
      {offline && (
        <p>Products could not be loaded. You can still review the boutique.</p>
      )}
      {selection?.product !== product ? (
        <p role="status">Checking your reviews…</p>
      ) : selection.error ? (
        <button onClick={() => retry((x) => x + 1)}>
          Retry loading your review
        </button>
      ) : (
        <Editor
          key={product}
          row={selection.row}
          productId={product}
          done={notify}
          close={() => notify("Review closed.")}
        />
      )}
    </>
  );
}
export default function ReviewPage() {
  const signed = !!localStorage.getItem("token");
  const [user, set] = useState(null),
    [error, fail] = useState(false);
  useEffect(() => {
    if (!signed) return;
    const c = new AbortController();
    api
      .get("/auth/profile", { signal: c.signal })
      .then(({ data }) => set(data))
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [signed]);
  return (
    <>
      <Header />
      <main className="kr kr-write">
        <div className="kr-portrait">
          <small>Khan’s Couture</small>
          <h1>
            Worn by <em>you.</em>
          </h1>
        </div>
        <section>
          <h2>Share your experience</h2>
          {!signed || error ? (
            <Link
              className="kr-login"
              to="/login"
              state={{ reviewPath: "/reviews" }}
            >
              Sign in to write a review
            </Link>
          ) : !user ? (
            <p>Loading your profile…</p>
          ) : user.isAdmin || user.role === "admin" ? (
            <p>
              Reviews are for customer accounts.{" "}
              <Link to="/admin?tab=reviews">Manage reviews</Link>
            </p>
          ) : (
            <Write user={user} />
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
