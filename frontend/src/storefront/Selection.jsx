import {validQuantity,Stitch} from "./Cloth";
import RequestPiece from "../components/RequestPiece";
import {notifyShopping} from "../components/ShoppingNotice";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, Photo, usePrice } from "../atelier/Common";
import { publicApi } from "../services/api";
import { primaryImage } from "./catalogue";
import { useCart } from "../pages/CartContext";
import "./customerFlow.css";
export const itemId = (i) => String(i.productId || i.id || i._id || "");
export async function liveProduct(item, signal) {
  const id = encodeURIComponent(itemId(item));
  try {
    return (await publicApi.get("/products/" + id, { signal })).data;
  } catch (e) {
    if (e.response?.status !== 404) throw e;
    return {
      ...(await publicApi.get("/signatures/" + id, { signal })).data,
      signature: true,
    };
  }
}
function options(p, shade, size) {
  const tracked = p.inventoryMode === "postgres",
    variants = p.variants || [];
  const colours = tracked
    ? [...new Set(variants.map((v) => v.colour).filter(Boolean))]
    : p.colours?.length
      ? p.colours
      : p.colors || [];
  const sizes = tracked
    ? [
        ...new Set(
          variants
            .filter((v) => (v.colour || "") === shade)
            .map((v) => v.size)
            .filter(Boolean),
        ),
      ]
    : p.sizes || [];
  const variant = variants.find(
    (v) => (v.colour || "") === shade && (v.size || "") === size,
  );
  const requiresSize =
    !!sizes.length &&
    (tracked ||
      !(
        p.stitchingType === "unstitched" ||
        p.collections?.includes("unstitched") ||
        ["unstitched", "discover"].includes(p.section)
      ));
  const stock = Number(tracked ? variant?.stock : p.stock) || 0;
  return { colours, sizes, requiresSize, variant, stock };
}
export function available(p) {
  return (
    !!p &&
    Number(p.price) > 0 &&
    (p.inventoryMode === "postgres"
      ? p.variants?.some((v) => v.stock > 0)
      : Number(p.stock) > 0)
  );
}
function init(item, p) {
  const { colours } = options(p, "", "");
  const colour = colours.includes(item.colour || item.color)
    ? item.colour || item.color
    : colours.length === 1
      ? colours[0]
      : "";
  const { sizes } = options(p, colour, "");
  return {
    item,
    p,
    colour,
    size: sizes.includes(item.size) ? item.size : "",
    stitching: !!item.stitching,
    quantity: Number(item.quantity) || 1,
    include: available(p),
  };
}
export async function checkBag(cart, signal) {
  const totals = new Map();
  const requests = new Map();
  await Promise.all(
    cart.map(async (i) => {
      const id = itemId(i);
      if (!requests.has(id)) requests.set(id, liveProduct(i, signal));
      const p = await requests.get(id),
        shade = i.colour || i.color || "",
        size = i.size || "";
      const { stock, sizes, colours, requiresSize } = options(p, shade, size);
      const key = JSON.stringify([
        itemId(i),
        ...(p.inventoryMode === "postgres" ? [shade, size] : []),
      ]);
      const amount = Number(((totals.get(key) || 0) + Number(i.quantity)).toFixed(2));
      totals.set(key, amount);
      if (!available(p) || stock <= 0)
        throw Object.assign(Error(i.title + " is made on demand for this selection. Request it on WhatsApp or choose another option."),{soldOut:{item:i,product:p}});
      if (amount > stock)
        throw Error(i.title + " has only " + stock + " available. Reduce the quantity in your bag.");
      if (
        (requiresSize && !size) ||
        (size && !sizes.includes(size)) ||
        (colours.length && !colours.includes(shade))
      )
        throw Error(
          i.title +
            " is unavailable in this selection. Please update your bag.",
        );
      if (Number(i.price) !== Number(p.price))
        throw Error(
          "The price of " +
            i.title +
            " changed. Remove it and add it again to confirm the new price.",
        );
    }),
  );
}
export function Selection({ items, close, move }) {
  const [rows, set] = useState(null),
    [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [done, finish] = useState(false);
  const format = usePrice(),
    { addSelection } = useCart();
  useEffect(() => {
    const c = new AbortController();
    Promise.all(
      items.map(async (item) => {
        try {
          return init(item, await liveProduct(item, c.signal));
        } catch (e) {
          return {
            item,
            include: false,
            error:
              e.response?.status === 404
                ? "No longer listed"
                : "Unable to check stock",
          };
        }
      }),
    ).then((r) => {
      if (!c.signal.aborted) set(r);
    });
    return () => c.abort();
  }, [items]);
  function change(i, values) {
    say("");
    set(rows.map((r, j) => (i === j ? { ...r, ...values } : r)));
  }
  async function submit(e) {
    e.preventDefault();
    wait(true);
    say("");
    try {
      const selection = rows
        .filter((r) => r.include)
        .map(({ item, p, colour, size, quantity, stitching }) => {
          const { stock, variant, requiresSize } = options(p, colour, size);
          if (
            !validQuantity(p,quantity) ||
            quantity > stock
          )
            throw Error(
              "Check the size, colour and quantity of " + p.title + ".",
            );
          return {
            productId: String(p._id || itemId(item)),
            title: p.title,
            img: primaryImage(p),
            price: p.price,
            size,
            colour,
            quantity, stitching:!!stitching,
            requiresSize,
            stock,
            tracked: p.inventoryMode === "postgres",
            sku: variant?.sku || p.sku || p.productCode || "",
            slug: p.slug || "",
          };
        });
      if (!selection.length) throw Error("Select an available piece.");
      await addSelection(selection);
      finish(true);
      let note=selection.map(item=>item.title).join(", ");
      if (move) {
        try {
          if (!(await move()))
            say(note="Added to your bag. The wishlist copy could not be removed.");
        } catch {
          say(note="Added to your bag. Check your wishlist before trying again.");
        }
      }
      notifyShopping("cart",true,note);
    } catch (err) {
      notifyShopping("cart",false,null,err.response?.data?.message||err.message);
      say(
        err.response?.data?.message ||
          err.message ||
          "Unable to update your bag.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={move ? "Move to bag" : "Order again"}
      close={() => {
        if (!busy) close();
      }}
    >
      <h2>
        {done ? "Added to your bag" : move ? "Move to bag" : "Order again"}
      </h2>
      {done ? (
        <>
          <p role="status">
            {notice || "Your previous bag items are still there."}
          </p>
          <Link to="/cart" className="at-btn">
            Review bag
          </Link>
        </>
      ) : !rows ? (
        <p role="status">Checking availability…</p>
      ) : (
        <form onSubmit={submit}>
          <p>Review current prices and select your options.</p>
          {rows.map(
            ({ item, p, colour, size, quantity, include, error }, i) => {
              const { colours, sizes, stock, requiresSize } = options(
                p || {},
                colour,
                size,
              );
              return (
                <div key={i} className="cf-selection">
                  <label>
                    <input
                      type="checkbox"
                      disabled={!available(p) || busy}
                      checked={include}
                      onChange={(e) => change(i, { include: e.target.checked })}
                    />
                    {p?.title || item.title}　{p && format(p)}
                  </label>
                  {!available(p) ? (
                    <><p>{error || (p ? "Made on demand" : "No longer listed")}</p>{p && <RequestPiece product={p} colour={colour} size={size}/>}</>
                  ) : (
                    include && (
                      <div className="cf-fields">
                        {!!colours.length && (
                          <label>
                            Colour
                            <select
                              required
                              value={colour}
                              onChange={(e) =>
                                change(i, { colour: e.target.value, size: "" })
                              }
                            >
                              <option value="">Choose colour</option>
                              {colours.map((c) => (
                                <option key={c}>{c}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {!!sizes.length && (
                          <label>
                            Size
                            <select
                              required={requiresSize}
                              value={size}
                              onChange={(e) =>
                                change(i, { size: e.target.value })
                              }
                            >
                              <option value="">Choose size</option>
                              {sizes.map((s) => (
                                <option
                                  key={s}
                                  disabled={!options(p, colour, s).stock}
                                >
                                  {s}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label>
                          {p.sellingUnit==="metre"?"Length (m)":"Quantity"}
                          <input
                            type="number"
                            required
                            min={p.sellingUnit==="metre" ? 0.01 : 1} step={p.sellingUnit==="metre" ? 0.01 : 1}
                            max={stock || undefined}
                            value={quantity ?? ""}
                            onChange={(e) =>
                              change(i, { quantity: e.target.value === "" ? "" : Number(e.target.value) })
                            }
                          />
                        </label>
                        <Stitch product={p} checked={rows[i].stitching} change={stitching=>change(i,{stitching})}/>
                      </div>
                    )
                  )}
                </div>
              );
            },
          )}
          {notice && <p role="alert">{notice}</p>}
          <button
            className="at-btn"
            disabled={busy || !rows.some((r) => r.include)}
          >
            {busy ? "Adding…" : "Add to bag"}
          </button>
        </form>
      )}
    </Dialog>
  );
}
export function WishCard({ item, remove }) {
  const [p, set] = useState(),
    [moving, open] = useState(false),
    [failed, fail] = useState(false);
  const format = usePrice(),
    path =
      p?.signature && p.slug
        ? "/signature/" + encodeURIComponent(p.slug)
        : "/product/" + encodeURIComponent(itemId(item));
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    fail(false);
    liveProduct(item, c.signal)
      .then(set)
      .catch((e) => {
        if (!c.signal.aborted) {
          set(null);
          fail(e.response?.status !== 404);
        }
      });
    return () => c.abort();
  }, [item.id]);
  return (
    <article>
      <div className="at-photo">
        <Link to={path} aria-label={"View " + item.title}>
          <Photo
            src={p ? primaryImage(p) : item.img}
            alt={item.title}
            loading="lazy"
          />
        </Link>
        <button
          type="button"
          aria-label={"Remove " + item.title + " from wishlist"}
          className="at-heart"
          onClick={() => remove(item.id)}
        >
          ♥
        </button>
      </div>
      <h2>
        <Link to={path}>
          {p?.isDemo && "Demo · "}
          {p?.title || item.title}
        </Link>
      </h2>
      <div className="kc-price-status"><span>{format(p || item)}</span>
      <small className={p&&!available(p)&&!failed?"kc-demand-badge":""}>
        {p === undefined
          ? "Checking…"
          : failed
            ? "Stock unknown"
            : available(p)
              ? "In stock"
              : p
                ? "Made on demand"
                : "No longer listed"}
      </small></div>
      {available(p) ? (
        <button className="at-btn line cf-move" onClick={() => open(true)}>
          Move to bag
        </button>
      ) : (
        p && <RequestPiece product={p}/>
      )}
      {moving && (
        <Selection
          items={[item]}
          close={() => open(false)}
          move={() => remove(item.id, true)}
        />
      )}
    </article>
  );
}
