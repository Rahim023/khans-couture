import {validQuantity,Stitch,Length,canStitch} from "../storefront/Cloth";
import { useMember } from "../access/Member";
import { SiteImage } from "../media/Media";
import { notifyShopping } from "../components/ShoppingNotice";
import { Score, useRatings } from "../reviews/Reviews";
import RequestPiece from "../components/RequestPiece";
import { useStockRefresh } from "../storefront/useStockRefresh";
import React, { useEffect, useState, useRef, useLayoutEffect } from "react";
import {
  Link,
  useSearchParams,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import {
  Heart,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import Header from "../components/Header";
import { api } from "../services/api";
import { primaryImage } from "../storefront/catalogue";
import { useWishlist } from "../pages/WishlistContext";
import { useCart } from "../pages/CartContext";
import { useCurrency } from "../context/CurrencyContext";
import { Dialog, Foot, Photo, usePrice } from "./Common";
import { SizeGuide } from "./SizeGuide";
const descriptions = {
  bridals: ["Bridal", ""],
  "ready-to-wear": [
    "Ready to Wear",
    "Everyday silhouettes, finished with delicate embroidery.",
  ],
  "luxury-pret": [
    "Luxury Prêt",
    "Hand-finished occasion wear for weddings and celebrations.",
  ],
  unstitched: [
    "Unstitched",
    "Choose the fabric set or have it tailored to your measurements.",
  ],
  all: ["All Pieces", "Explore the complete collection."],
};
const list = (v) => [v].flat().filter((t) => typeof t === "string" && t.trim());
const colours = (p) => list(p.colours || p.colors);
const available = (p) =>
  p.inventoryMode==="postgres" ? p.variants?.some(v=>v.stock>0) : Number(p.stock)>0;
const fields = {
  "Garment type": (p) => list(p.category==="Garment"?"":p.category),
  Fabric: (p) =>
    list(
      typeof p.fabric === "string"
        ? p.fabric
        : [p.fabric?.top, p.fabric?.bottom, p.fabric?.dupatta],
    ),
  Colour: colours,
  Embroidery: (p) =>
    list([p.embroidery?.type, ...list(p.embroidery?.techniques)]),
  Occasion: (p) => list(p.occasion),
  Size: (p) => list(p.sizes),
  Availability: (p) => [available(p) ? "In stock" : "Out of stock"],
  "Made to order": (p) => [p.madeToOrder?.available ? "Yes" : "No"],
};
const sorts = {
  Featured: (p) => -Number(p.merchandising?.isFeatured || p.trending || 0),
  "Newest first": (p) => -(Date.parse(p.createdAt) || 0),
  "Price low to high": (p) => Number(p.price) || Infinity,
  "Price high to low": (p) => -Number(p.price) || Infinity,
  "Most popular": (p) =>
    -Number(p.merchandising?.isBestseller || p.trending || 0),
};
function matches(p, q, convert) {
  const term = (q.get("q") || "").toLowerCase().trim();
  if (
    term &&
    ![
      p.title,
      p.name,
      p.productCode,
      ...Object.values(fields).flatMap((f) => f(p)),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term)
  )
    return false;
  const price = Number(convert(p.price));
  if (
    (q.get("min") && price < Number(q.get("min"))) ||
    (q.get("max") && price > Number(q.get("max")))
  )
    return false;
  return Object.entries(fields).every(
    ([name, values]) =>
      !q.has(name) || q.getAll(name).some((v) => values(p).includes(v)),
  );
}
function HeartButton({ p }) {
  const { wishlist, addToWishlist, removeFromWishlist } = useWishlist();
  const saved = wishlist.some((i) =>
    [i.productId, i.id, i._id].includes(p._id),
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const { requireLogin } = useMember();
  async function toggle() {
    if (!requireLogin()) return;
    setBusy(true);
    try {
      const ok = saved
        ? await removeFromWishlist(p._id)
        : await addToWishlist({ ...p, img: primaryImage(p) });
      setError(!ok && !!localStorage.getItem("token"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="at-heart"
        aria-label={"Wishlist " + p.title}
        aria-pressed={saved}
        disabled={busy}
        onClick={toggle}
      >
        <Heart size={18} fill={saved ? "currentColor" : "none"} />
      </button>
      {error && <small role="alert">Wishlist unavailable</small>}
    </>
  );
}
function Gallery({ p, big = false, open }) {
  const urls = [
    ...new Set(
      [
        primaryImage(p),
        ...(p.images || []).map((img) => primaryImage({ images: [img] })),
      ].filter(Boolean),
    ),
  ];
  const [idx, set] = useState(0),
    start = useRef(null),
    skip = useRef(false);
  function move(d) {
    if (urls.length > 1) set((i) => (i + d + urls.length) % urls.length);
  }
  return (
    <div
      className="at-photo"
      onTouchStart={(e) => {
        start.current = e.touches[0].clientX;
        skip.current = false;
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - start.current;
        if (Math.abs(dx) > 40 && urls.length > 1) {
          skip.current = true;
          move(dx > 0 ? -1 : 1);
        }
      }}
    >
      <button
        aria-label={"View " + p.title}
        onClick={() => {
          if (!skip.current) open();
          skip.current = false;
        }}
        onMouseEnter={() => {
          if (!big && urls.length > 1 && matchMedia("(hover:hover)").matches)
            set(1);
        }}
        onMouseLeave={() => {
          if (!big && matchMedia("(hover:hover)").matches) set(0);
        }}
      >
        <Photo src={urls[idx]} alt={p.title} loading={big ? "eager" : "lazy"} />
      </button>
      {big &&
        urls.length > 1 &&
        [-1, 1].map((d) => (
          <button
            key={d}
            className={d === 1 ? "at-right" : "at-left"}
            aria-label={d === 1 ? "Next image" : "Previous image"}
            onClick={() => move(d)}
          >
            {d === 1 ? <ChevronRight /> : <ChevronLeft />}
          </button>
        ))}
      {!big && (
        <>
          <HeartButton p={p} />
          <button className="at-eye" onClick={open} aria-label="Quick view">
            <Eye size={16} />
            <span>Quick view</span>
          </button>
        </>
      )}
    </div>
  );
}
function Quick({ p, close, cloth }) {
  const [stitching,setStitching]=useState(false), [length,setLength]=useState(1);
  const quantity=p.sellingUnit==="metre"?length:1;
  const { requireLogin } = useMember();
  const format = usePrice(),
    { addToCart } = useCart();
  const [guide, setGuide] = useState(false),
    [busy, setBusy] = useState(false);
  const tracked = p.inventoryMode === "postgres",
    variants = p.variants || [],
    cs = tracked ? [...new Set(variants.map((v) => v.colour))] : colours(p);
  const [colour, setColour] = useState(cs[0] || ""),
    [size, setSize] = useState("");
  const sizes = tracked
    ? [
        ...new Set(
          variants
            .filter((v) => v.colour === colour)
            .map((v) => v.size)
            .filter(Boolean),
        ),
      ]
    : cloth
      ? []
      : list(p.sizes);
  const variant = variants.find(
    (v) => v.colour === colour && (v.size || "") === size,
  );
  const inStock=tracked?variants.some(v=>(v.colour||"")===(colour||"")&&(!size||v.size===size)&&v.stock>0):available(p);
  const detail = "/product/" + encodeURIComponent(p._id);
  const customise =
    "/custom-order?piece=" +
    encodeURIComponent(p._id) +
    "&colour=" +
    encodeURIComponent(colour);
  async function buy() {
    if (!requireLogin()) return;
    if (sizes.length && !size) return notifyShopping("cart",false,null,"Choose a size first.");
    if (!validQuantity(p,quantity) || (tracked && !(variant?.stock >= quantity)))
      return notifyShopping("cart",false,null,"This combination is unavailable.");
    setBusy(true);
    try {
      await addToCart({
        productId: p._id,
        title: p.title,
        price: p.price,
        img: primaryImage(p),
        quantity, stitching,
        size,
        colour,
        sku: variant?.sku || p.sku || p.productCode || "",
        requiresSize: !!sizes.length,
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={p.title} close={close} kind="at-quick">
      <Gallery big p={p} open={() => {}} />
      <section>
        <span className="at-tag">
          {p.isDemo ? "Demo · " : ""}
          {p.category}
        </span>
        <HeartButton p={p} />
        <h2>{p.title}</h2>
        <p>{format(p)}</p>
        <hr />
        {p.madeToOrder?.available && (
          <p>
            Made to order{" "}
            {p.madeToOrder.estimatedDays
              ? "· " + p.madeToOrder.estimatedDays + " days"
              : ""}
          </p>
        )}
        {cs.length > 0 && (
          <label>
            Colour
            <select
              value={colour}
              onChange={(e) => {
                if (!requireLogin()) return;
                setColour(e.target.value);
                setSize("");
              }}
            >
              {cs.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        )}
        {sizes.length > 0 && (
          <>
            <div className="at-row">
              Select size
              <button className="at-under" onClick={() => setGuide(true)}>
                Size guide
              </button>
            </div>
            <div className="at-chips">
              {sizes.map((v) => (
                <button
                  key={v}
                  disabled={
                    tracked &&
                    !variants.some(
                      (x) => x.size === v && x.colour === colour && x.stock > 0,
                    )
                  }
                  aria-pressed={size === v}
                  onClick={() => {
                    if (requireLogin()) setSize(v);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          </>
        )}
        {p.sellingUnit==="metre" && <Length value={length} change={setLength} stock={tracked?variant?.stock:p.stock}/>}
        <Stitch product={p} checked={stitching} change={setStitching}/>
        {inStock && p.price > 0 ? (
          <button className="at-btn" disabled={busy} onClick={buy}>
            Add to bag
          </button>
        ) : (
          <RequestPiece product={p} stitching={stitching} quantity={quantity} colour={colour} size={size} className="at-btn"/>
        )}
        {canStitch(p) && inStock && (
          <Link className="at-btn line" to={customise}>
            Customise &amp; stitch
          </Link>
        )}
        <Link className="at-under" to={detail}>
          View full details
        </Link>
      </section>
      {guide && <SizeGuide close={() => setGuide(false)} />}
    </Dialog>
  );
}
function Filter({ rows, q, apply, close }) {
  const { currency, convertPrice } = useCurrency();
  const [draft, set] = useState(() => new URLSearchParams(q));
  function change(k, v, multi = false) {
    let n = new URLSearchParams(draft);
    if (multi) {
      if (n.getAll(k).includes(v)) n.delete(k, v);
      else n.append(k, v);
    } else if (v) n.set(k, v);
    else n.delete(k);
    set(n);
  }
  const count = rows.filter((p) => matches(p, draft, convertPrice)).length;
  return (
    <Dialog title="Filters" close={close} kind="at-drawer">
      <h2>Filters</h2>
      <h3>Price range · {currency}</h3>
      <div className="at-pair">
        {["min", "max"].map((k) => (
          <label key={k}>
            {k === "min" ? "Minimum" : "Maximum"}
            <input
              type="number"
              min="0"
              value={draft.get(k) || ""}
              onChange={(e) => change(k, e.target.value)}
            />
          </label>
        ))}
      </div>
      {Object.entries(fields).map(([k, values]) => {
        const options = [...new Set(rows.flatMap(values))].sort();
        return (
          !!options.length && (
            <details key={k} open={["Colour", "Fabric"].includes(k)}>
              <summary>{k}</summary>
              <div className="at-pair">
                {options.map((v) => (
                  <label key={v}>
                    <input
                      type="checkbox"
                      checked={draft.getAll(k).includes(v)}
                      onChange={() => change(k, v)}
                    />{" "}
                    {v}
                  </label>
                ))}
              </div>
            </details>
          )
        );
      })}
      <div className="at-actions">
        <button onClick={() => set(new URLSearchParams())}>Reset</button>
        <button className="at-btn" onClick={() => apply(draft)}>
          Show {count} designs
        </button>
      </div>
    </Dialog>
  );
}
export default function Shop({ collection = "all" }) {
  return <Catalogue key={collection} collection={collection} />;
}
function Catalogue({ collection }) {
  const ratings = useRatings();
  const [title, copy] = descriptions[collection],
    bridal = collection === "bridals",
    cloth = collection === "unstitched";
  const [rows, setRows] = useState(null),
    [error, fail] = useState(""),
    [version, retry] = useState(0),
    [dialog, show] = useState(null);
  const [q, setQ] = useSearchParams(),
    { key } = useLocation(),
    nav = useNavigationType(),
    grid = useRef();
  const { convertPrice } = useCurrency(),
    format = usePrice();
  const close = () => show(null);
  const refresh = useStockRefresh(true, 30000);
  const currentPiece = dialog?._id && rows?.find(row => row._id === dialog._id);
  useEffect(() => {
    const ac = new AbortController(),
      signal = ac.signal;
    fail("");
    async function load() {
      let result = [];
      for (let page = 1; !signal.aborted; page++) {
        const { data } = await api.get("/products", {
          params: {
            collection: collection === "all" ? undefined : collection,
            sort: "featured",
            limit: 100,
            page,
          },
          signal,
        });
        result.push(...(Array.isArray(data) ? data : data.products));
        if (!data.products?.length || !(page < data.pagination?.pages)) break;
      }
      if (collection === "luxury-pret") {
        try {
          const { data } = await api.get("/signatures", { signal });
          result.push(...(Array.isArray(data) ? data : data.products || []));
        } catch {
          if (!signal.aborted)
            fail("Signature pieces are temporarily unavailable.");
        }
      }
      if (!signal.aborted)
        setRows([
          ...new Map(
            result.filter(p => p?._id || p?.id).map((p) => [
              String(p._id || p.id),
              { ...p, _id: p._id || p.id, title: p.title || p.name },
            ]),
          ).values(),
        ]);
    }
    load().catch(() => {
      if (!signal.aborted) {
        fail("Unable to load this collection.");
        setRows([]);
      }
    });
    return () => ac.abort();
  }, [collection, version, refresh]);
  useLayoutEffect(() => {
    if (!rows) {
      window.scrollTo(0, 0);
      return;
    }
    const id = "kc-grid-" + collection + key;
    let y = 0;
    try {
      y = Number(sessionStorage.getItem(id)) || 0;
    } catch {}
    if (nav === "POP" && y) window.scrollTo(0, y);
    else if (q.size || window.location.hash === "#catalogue")
      grid.current.scrollIntoView();
    else window.scrollTo(0, 0);
    function save() {
      try {
        sessionStorage.setItem(id, String(window.scrollY));
      } catch {}
    }
    window.addEventListener("scroll", save);
    return () => window.removeEventListener("scroll", save);
  }, [key, !!rows]);
  const found = (rows || []).filter((p) => matches(p, q, convertPrice)),
    sort = sorts[q.get("sort")];
  if (typeof sort === "function" && Object.hasOwn(sorts, q.get("sort")))
    found.sort((a, b) => sort(a) - sort(b));
  const pages = Math.ceil(found.length / 20),
    page = Math.min(pages || 1, Math.max(1, parseInt(q.get("page")) || 1)),
    first = (page - 1) * 20;
  function update(n, k, v) {
    if (k !== "page") n.delete("page");
    if (k) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    close();
    setQ(n);
  }
  const change = (k, v) => update(new URLSearchParams(q), k, v);
  const count = rows ? rows.length + " designs" : "Loading designs…";
  const intro = (
    <>
      <span className="at-tag">
        {bridal ? "Bridal　/　" : ""}
        {count}
      </span>
      <h1>{bridal ? "The Bridal Collection" : title}</h1>
    </>
  );
  return (
    <>
      <Header />
      <main className="at">
        {bridal ? (
          <>
            <section className="at-ceremony">
              {intro}
              <em>For the moments that become forever.</em>
              <p>Made to order, with every detail tailored to you.</p>
              <div className="at-actions">
                <a href="#catalogue" className="at-btn ivory">
                  Explore collection
                </a>
                <Link className="at-btn white" to="/bridal-enquiry">
                  Create your bridal look
                </Link>
              </div>
            </section>
            <section className="at-consult">
              <SiteImage slot="shopDetail" src="/kc/embroidery.webp" alt="Hand embroidery" />
              <div>
                <h2>A bridal piece of your own</h2>
                <p>Bespoke design　·　Hand embroidery　·　Personal fitting</p>
              </div>
              <Link className="at-btn" to="/bridal-enquiry">
                Request a bridal consultation
              </Link>
            </section>
            <h2 className="at-explore">Explore Bridal</h2>
          </>
        ) : (
          <section className="at-intro">
            <div>
              <Link to="/">Home</Link>　/　
              <Link to="/products">Collections</Link>　/　{title}
            </div>
            {intro}
            <p>{copy}</p>
            {cloth && (
              <div className="at-actions">
                <a className="at-btn" href="#catalogue">
                  Shop unstitched
                </a>
                <Link className="at-btn line" to="/custom-order">
                  Explore custom stitching
                </Link>
              </div>
            )}
          </section>
        )}
        <section id="catalogue" ref={grid} className="at-gridwrap">
          <p className="at-mobile">{found.length} designs</p>
          <div className="at-tools">
            <button onClick={() => show("filter")}>
              <SlidersHorizontal /> Filters
            </button>
            <span>{found.length} designs</span>
            <button onClick={() => show("search")}>
              <Search />
              Search
            </button>
            <label>
              <ArrowUpDown /> Sort by
              <select
                aria-label="Sort by"
                value={q.get("sort") || "Featured"}
                onChange={(e) => change("sort", e.target.value)}
              >
                {Object.keys(sorts).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          {Array.from(q.keys()).some((k) => k !== "page") && (
            <div className="at-chips">
              {[...q]
                .filter(([k]) => k !== "page")
                .map(([k, v]) => (
                  <button
                    key={k + v}
                    onClick={() => {
                      const n = new URLSearchParams(q);
                      n.delete(k, v);
                      update(n);
                    }}
                  >
                    {k === "q" ? "Search" : k} · {v} ×
                  </button>
                ))}
              <button onClick={() => update(new URLSearchParams())}>
                Clear all
              </button>
            </div>
          )}
          {error && (
            <p role="alert">
              {error}{" "}
              <button
                className="at-under"
                onClick={() => {
                  fail("");
                  setRows(null);
                  retry(version + 1);
                }}
              >
                Retry
              </button>
            </p>
          )}
          {!rows ? (
            <p role="status">Loading designs…</p>
          ) : !found.length && !error ? (
            <p>
              No designs found.{" "}
              <button
                className="at-under"
                onClick={() => update(new URLSearchParams())}
              >
                Reset filters
              </button>
            </p>
          ) : null}
          <div className="at-grid">
            {found.slice(first, first + 20).map((p) => (
              <article key={p._id}>
                <Gallery p={p} open={() => show(p)} />
                <button onClick={() => show(p)}>
                  <h3>
                    {p.isDemo && "Demo · "}
                    {p.title}
                  </h3>
                  <Score stats={ratings?.get(String(p._id))}/>
                  {format(p)}
                  {!available(p) && <small>Out of stock</small>}
                </button>
                {!available(p)&&<RequestPiece product={p}/>}
              </article>
            ))}
          </div>
          {!!found.length && (
            <nav className="at-pages" aria-label="Catalogue pages">
              Showing {first + 1}–{Math.min(first + 20, found.length)} of{" "}
              {found.length} designs
              <div>
                <button
                  disabled={page <= 1}
                  aria-label="Previous page"
                  onClick={() => change("page", page - 1)}
                >
                  <ChevronLeft />
                </button>
                {Array.from({ length: pages }, (_, i) => i + 1)
                  .filter((i) => Math.abs(i - page) <= 2)
                  .map((i) => (
                    <button
                      key={i}
                      aria-current={page === i ? "page" : undefined}
                      onClick={() => change("page", i)}
                    >
                      {i}
                    </button>
                  ))}
                <button
                  disabled={page >= pages}
                  aria-label="Next page"
                  onClick={() => change("page", page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </nav>
          )}
        </section>
        <Foot />
        {dialog === "filter" && (
          <Filter rows={rows || []} q={q} apply={update} close={close} />
        )}
        {dialog === "search" && (
          <Dialog title="Search designs" close={close}>
            <h2>Search {title}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                change("q", e.target.elements.term.value.trim());
              }}
            >
              <input
                name="term"
                autoFocus
                defaultValue={q.get("q") || ""}
                placeholder="Name, fabric, colour or product code"
              />
              <button className="at-btn">Search</button>
            </form>
          </Dialog>
        )}
        {currentPiece && (
          <Quick
            p={currentPiece}
            close={close}
            cloth={cloth || currentPiece.collections?.includes("unstitched")}
          />
        )}
      </main>
    </>
  );
}
