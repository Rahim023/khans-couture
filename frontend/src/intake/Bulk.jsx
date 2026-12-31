import PopupModal from "../components/PopupModal";
import { Choice, Details, Visibility } from "./Settings";
import { api } from "../services/api";
import React, { useEffect, useState, useRef } from "react";
import {
  CloudUpload,
  Star,
  Grid2X2,
  Hand,
  FolderOpen,
  Pencil,
  Undo2,
} from "lucide-react";
import { Editor, Field, Pick, Thumb } from "./Editor";
import {
  blank,
  measured,
  group,
  move,
  labels,
  options,
  issue,
  send,
  photos,
  draft,
} from "./batch";
import "./intake.css";
const steps = [
  "Add photos",
  "Group photos",
  "Product details",
  "Review & save",
];
function Dialog({ children, close }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} className="bi bi-card">
      {children}
      <button className="bi-btn main" onClick={close}>
        Done
      </button>
    </dialog>
  );
}
export default function Bulk({ owner, exit, refresh }) {
  const [codes, setCodes] = useState({});
  const [step, go] = useState(0),
    [rows, set] = useState([]),
    [source, load] = useState([]),
    [method, select] = useState("fixed"),
    [count, num] = useState(4),
    [sort, order] = useState("name"),
    [page, jump] = useState(0),
    [active, pick] = useState(null),
    [editing, edit] = useState(null),
    [past, remember] = useState([]),
    [common, change] = useState({}),
    [note, say] = useState(""),
    [available, resume] = useState(false),
    [busy, lock] = useState(false),
    [status, choose] = useState(""),
    [, render] = useState(0);
  useEffect(() => {
    if (step === 3)
      api
        .get("/admin/intake/preview")
        .then((r) => setCodes(r.data))
        .catch(() => setCodes({}));
  }, [step]);
  const drag = useRef(null),
    stop = useRef(false);
  const key = "intake-" + owner;
  const ownsDraft = useRef(false);
  const [warning,ask]=useState(null);
  function protectDraft(action) {
    if(!available||ownsDraft.current)return action();
    ask({title:"Replace saved draft?",message:"Your previous local draft and unfinished uploads will be replaced.",action,label:"Replace draft"});
  }
  const selected = rows.filter((r) => r.selected),
    files = selected.flatMap((r) => r.photos),
    invalid = selected.filter(issue),
    done = selected.filter((r) => r.done),
    waiting = selected.filter((r) => !r.done);
  const per = step === 1 ? 6 : 10,
    total = Math.max(1, Math.ceil(rows.length / per)),
    start = Math.min(page, total - 1) * per;
  function estimate(r, i) {
    const collection = r.collections[0],
      code = codes[collection];
    if (!code || !r.selected) return "—";
    const number =
      code.next +
      rows
        .slice(0, i)
        .filter(
          (other) => other.selected && other.collections[0] === collection,
        ).length;
    return (
      code.prefix +
      String(number).padStart(4, "0") +
      (options(r).length > 1 ? "-01…" : "")
    );
  }
  function regroup() {
    ask({title:"Regroup photos?",message:"Keep the photos and reset all product details.",label:"Regroup",action:()=>{
      load(rows.flatMap(r=>r.photos));set([]);next(0);
    }});
  }
  const shown = rows.slice(start, start + per);
  useEffect(() => {
    draft(key)
      .then((data) => resume(!!data))
      .catch(() => say("Local drafts unavailable. Enable browser storage."));
  }, [key]);
  useEffect(() => {
    if (!busy) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  function next(s) {
    jump(0);
    go(s);
    pick(null);
    say("");
    window.scrollTo(0, 0);
  }
  function update(i, v) {
    set((old) => old.map((r, j) => (i === j ? { ...r, ...v } : r)));
  }
  function revise(newRows) {
    if (!newRows.length) return say("Keep one photo or regroup to start over.");
    remember([...past.slice(-9), rows]);
    set(newRows);
    pick(null);
  }
  function add(p, folder = false) {
    if (folder) select("folders");
    load([...source, ...p]);
    say("");
  }
  function save(){protectDraft(saveDraft)}
  async function saveDraft() {
    try {
      await draft(key, { rows, step, source, method, count, sort, status });
      ownsDraft.current = true;
      resume(true);
      say("Draft saved on this device. No new photos uploaded.");
    } catch {
      say("Draft could not be saved. Check available browser storage.");
    }
  }
  async function restore() {
    try {
      const d = await draft(key);
      if (!d) return;
      ownsDraft.current = true;
      set(d.rows);
      load(d.source);
      select(d.method);
      num(d.count);
      order(d.sort);
      choose(d.status);
      next(d.step);
      remember([]);
    } catch {
      say("Could not open the draft.");
    }
  }
  function preview() {
    if (
      !source.length ||
      (method === "fixed" &&
        (!Number.isInteger(count) || count < 1 || count > 40))
    )
      return say("Add photos and choose 1–40 per product.");
    if (method === "folders" && source.some((p) => !p.file.webkitRelativePath))
      return say("Use Choose folder for folder grouping.");
    const result = group(source, method, count, sort);
    set(result);
    remember([]);
    next(1);
    load([]);
    if (method === "fixed" && source.length % count)
      say(
        "The final group is incomplete. Check the photo sequence before continuing.",
      );
  }
  function attempt(s) {
    if (!selected.length || invalid.length)
      return say("Select complete products before saving.");
    protectDraft(()=>run(s));
  }
  async function run(s) {
    if (busy) return;
    lock(true);
    stop.current = false;
    choose(s);
    next(4);
    const batch = { rows, step: 4, source: [], method, count, sort, status: s };
    try {
      await draft(key, batch);
      ownsDraft.current = true;
      resume(true);
      let index = 0;
      async function worker() {
        while (!stop.current && index < waiting.length) {
          const row = waiting[index++];
          row.error = "";
          row.running = true;
          try {
            row.done = await send(row, s, () => render((n) => n + 1));
          } catch (e) {
            row.error =
              e.response?.data?.message ||
              "Upload interrupted. Retry this product.";
          } finally {
            row.running = false;
            render((n) => n + 1);
          }
        }
      }
      await Promise.all([worker(), worker()]);
      const left = rows.filter((r) => !r.selected);
      if (selected.every((r) => r.done)) {
        await draft(
          key,
          left.length ? { ...batch, step: 2, rows: left, status: "" } : null,
        );
        resume(!!left.length);
      } else await draft(key, batch);
      refresh();
    } catch {
      say(
        "Could not save the recovery draft. Check browser storage before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  const pager = (
    <div className="bi-line">
      <span>
        {start + 1}–{Math.min(start + per, rows.length)} of {rows.length}{" "}
        products
      </span>
      <div className="bi-tools">
        <button disabled={!start} onClick={() => jump(start / per - 1)}>
          Previous
        </button>
        　
        <button
          disabled={start + per >= rows.length}
          onClick={() => jump(start / per + 1)}
        >
          Next →
        </button>
      </div>
    </div>
  );
  const progress = files.filter((p) => p.hash).length;
  const allSelected = rows.every((r) => r.selected);
  const apply = () => {
    const v = Object.fromEntries(
      Object.entries(common).filter(([, v]) => v !== ""),
    );
    if (v.collection) {
      v.collections = [v.collection];
      delete v.collection;
    }
    if (!Object.keys(v).length) return say("Enter at least one shared value.");
    if (v.channel) {
      v.online = v.channel !== "showroom";
      v.showroom = v.channel !== "online";
      delete v.channel;
    }
    if (v.hasEmbroidery === false) {
      v.embroidery = "";
      v.techniques = [];
    }
    if (
      v.markup !== undefined &&
      (!Number.isFinite(+v.markup) ||
        +v.markup < 0 ||
        selected.some((r) => !(+(v.cost ?? r.cost) > 0)))
    )
      return say("Check markup and cost on selected products.");
    const prefix = v.namePrefix?.trim();
    delete v.namePrefix;
    set(
      rows.map((r, index) =>
        r.selected
          ? {
              ...r,
              ...v,
              price:
                v.markup !== undefined
                  ? ((v.cost ?? r.cost) * (1 + v.markup / 100)).toFixed(2)
                  : (v.price ?? r.price),
              title:
                prefix && !r.title.trim()
                  ? prefix + " " + String(index + 1).padStart(3, "0")
                  : r.title,
              variants: r.variants?.map((o) =>
                v.stock !== undefined ? { ...o, stock: v.stock } : o,
              ),
            }
          : r,
      ),
    );
    say("Applied shared details to " + selected.length + " products.");
    change({});
  };
  return (
    <div className="bi">
      <PopupModal isOpen={!!warning} title={warning?.title} message={warning?.message} actionLabel={warning?.label} tone="warning" closeModal={()=>ask(null)} onAction={()=>{ask(null);warning?.action()}}/>
      <div className="bi-line">
        <button
          disabled={busy}
          onClick={() =>
            step === 1
              ? regroup()
              : step > 0 && step < 4
                ? next(step - 1)
                : exit()
          }
        >
          ← {step === 0 || step === 4 ? "Products" : "Back"}
        </button>
        <div className="bi-tools">
          {step === 0 && available && (
            <button onClick={restore}>Resume draft</button>
          )}
          {step < 4 && (
            <button
              className="bi-btn"
              disabled={!source.length && !rows.length}
              onClick={save}
            >
              Save local draft
            </button>
          )}
          {step === 0 && (
            <button className="bi-btn main" onClick={preview}>
              Preview groups →
            </button>
          )}
          {step === 1 && (
            <button
              disabled={
                !rows.length ||
                rows.some((r) => !r.photos.length || r.photos.length > 40)
              }
              className="bi-btn main"
              onClick={() => next(2)}
            >
              Product details →
            </button>
          )}
          {step === 2 && (
            <button
              className="bi-btn main"
              disabled={!selected.length}
              onClick={() => next(3)}
            >
              Review batch →
            </button>
          )}
          {step === 3 && (
            <button
              className="bi-btn main"
              disabled={!!invalid.length || !selected.length}
              onClick={() => attempt(status || "draft")}
            >
              {status === "published"
                ? "Publish " + selected.length
                : status === "archived"
                  ? "Archive " + selected.length
                  : "Create " + selected.length + " drafts"}
            </button>
          )}
        </div>
      </div>
      <div className="bi-steps">
        {steps.map((v, i) => (
          <div key={v} className={step >= i ? "reached" : ""}>
            <b>{i < step ? "✓" : i + 1}</b>
            {v}
          </div>
        ))}
      </div>
      {note && (
        <p className="bi-note" role="status">
          {note}
        </p>
      )}
      {step === 0 && (
        <>
          {available && (
            <p>
              A draft is saved on this device. Saving or starting a new upload
              will replace it.
            </p>
          )}
          <div
            className="bi-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              try {
                add(photos(e.dataTransfer.files));
              } catch (err) {
                say(err.message);
              }
            }}
          >
            <CloudUpload size={34} />
            <h2>
              {source.length
                ? source.length + " photos selected"
                : "Drop photos here"}
            </h2>
            <p>
              JPG, PNG or WebP · 10 MB each · Group locally before uploading
            </p>
            <div className="bi-tools">
              <Pick add={(p) => add(p)}>Choose photos</Pick>
              <Pick folder add={(p) => add(p, true)}>
                Choose folder
              </Pick>
              {source.length > 0 && (
                <button onClick={() => load([])}>Clear</button>
              )}
            </div>
          </div>
          <h2>How are your photos organised?</h2>
          <div className="bi-grid">
            {[
              [
                "fixed",
                "Fixed count",
                "Same number of photos per suit",
                Grid2X2,
              ],
              [
                "manual",
                "Group manually",
                "Start separately and combine photos",
                Hand,
              ],
              [
                "folders",
                "One folder per product",
                "Choose a parent folder of suits",
                FolderOpen,
              ],
            ].map(([k, v, d, Icon]) => (
              <button
                key={k}
                aria-pressed={method === k}
                className="bi-card"
                onClick={() => select(k)}
              >
                <Icon size={23} />
                <b>{v}</b>
                <p>{d}</p>
              </button>
            ))}
          </div>
          <div className="bi-fields">
            {method === "fixed" && (
              <label>
                Photos per product
                <input
                  type="number"
                  min="1"
                  max="40"
                  value={count || ""}
                  onChange={(e) => num(Number(e.target.value))}
                />
              </label>
            )}
            <label>
              Photo order
              <select value={sort} onChange={(e) => order(e.target.value)}>
                <option value="name">File name (A–Z)</option>
                <option value="date">Last modified</option>
                <option value="selected">Selection order</option>
              </select>
            </label>
            {source.length > 0 && count > 0 && (
              <b>{group(source, method, count, sort).length} product groups</b>
            )}
          </div>
          <p>
            Check the order carefully. One missing photo can shift every group
            after it.
          </p>
        </>
      )}
      {step === 1 && (
        <>
          <div className="bi-line">
            <b>
              {rows.length} products · {rows.flatMap((r) => r.photos).length}{" "}
              photos
            </b>
            <div className="bi-tools">
              <button
                disabled={!past.length}
                onClick={() => {
                  set(past.at(-1));
                  remember(past.slice(0, -1));
                  pick(null);
                }}
              >
                <Undo2 size={16} /> Undo
              </button>
              <button onClick={regroup}>Regroup</button>
              <Pick add={(p) => revise([...rows, { ...blank(), photos: p }])}>
                + Product
              </Pick>
            </div>
          </div>
          <p>
            Drag onto another photo to reorder, or tap to move. The star marks
            the cover. Each product needs 1–40 photos.
          </p>
          <div className="bi-grid">
            {shown.map((r, n) => {
              const i = n + start;
              return (
                <div
                  key={r.id}
                  className="bi-card"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag.current) revise(move(rows, ...drag.current, i));
                    drag.current = null;
                  }}
                >
                  <div className="bi-line">
                    <b>Product {String(i + 1).padStart(3, "0")}</b>
                    <span>{r.photos.length} photos</span>
                  </div>
                  <div className="bi-pics">
                    {r.photos.map((p, j) => (
                      <button
                        draggable
                        key={p.id}
                        aria-label={"Select " + p.file.name}
                        aria-pressed={active?.i === i && active.j === j}
                        onClick={() =>
                          pick(
                            active?.i === i && active.j === j ? null : { i, j },
                          )
                        }
                        onDragStart={() => {
                          drag.current = [i, j];
                        }}
                        onDragEnd={() => (drag.current = null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (drag.current)
                            revise(move(rows, ...drag.current, i, j));
                          drag.current = null;
                        }}
                      >
                        <Thumb photo={p} />
                        {!j && <Star size={20} />}
                      </button>
                    ))}
                  </div>
                  {active?.i === i ? (
                    <div className="bi-tools">
                      <select
                        aria-label="Move photo to product"
                        value=""
                        onChange={(e) =>
                          revise(move(rows, i, active.j, +e.target.value))
                        }
                      >
                        <option value="" disabled>
                          Move to…
                        </option>
                        {rows.map(
                          (d, k) =>
                            k !== i && (
                              <option key={d.id} value={k}>
                                Product {k + 1}
                              </option>
                            ),
                        )}
                      </select>
                      <button
                        onClick={() => revise(move(rows, i, active.j, i, 0))}
                      >
                        Set cover
                      </button>
                      <button
                        disabled={!active.j}
                        onClick={() =>
                          revise(move(rows, i, active.j, i, active.j - 1))
                        }
                      >
                        Earlier
                      </button>
                      <button
                        disabled={!active.j}
                        onClick={() =>
                          revise(
                            rows.flatMap((d, k) =>
                              i === k
                                ? [
                                    {
                                      ...d,
                                      photos: d.photos.slice(0, active.j),
                                    },
                                    {
                                      ...blank(),
                                      photos: d.photos.slice(active.j),
                                    },
                                  ]
                                : d,
                            ),
                          )
                        }
                      >
                        Split here
                      </button>
                      <button
                        onClick={() =>
                          revise(
                            rows
                              .map((d, k) =>
                                i === k
                                  ? {
                                      ...d,
                                      photos: d.photos.filter(
                                        (_, j) => active.j !== j,
                                      ),
                                    }
                                  : d,
                              )
                              .filter((d) => d.photos.length),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="bi-tools">
                      <button
                        disabled={i === rows.length - 1}
                        onClick={() =>
                          revise(
                            rows.flatMap((d, k) =>
                              k === i
                                ? [
                                    {
                                      ...d,
                                      photos: d.photos.concat(
                                        rows[k + 1].photos,
                                      ),
                                    },
                                  ]
                                : k === i + 1
                                  ? []
                                  : [d],
                            ),
                          )
                        }
                      >
                        Merge next
                      </button>
                      <Pick
                        add={(p) =>
                          revise(
                            rows.map((d, k) =>
                              k === i
                                ? { ...d, photos: d.photos.concat(p) }
                                : d,
                            ),
                          )
                        }
                      >
                        + Photo
                      </Pick>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {pager}
        </>
      )}
      {step === 2 && (
        <div className="bi-card">
          <b>Edit {selected.length} selected products</b>
          <p>
            Only filled fields change. Stock applies to each variant. Markup
            overrides the selling price.
          </p>
          <Details
            bulk
            r={common}
            update={(v) => change({ ...common, ...v })}
          />
          <div className="bi-fields">
            <label>
              Collection
              <select
                value={common.collection || ""}
                onChange={(e) =>
                  change({ ...common, collection: e.target.value })
                }
              >
                <option value="">Keep existing</option>
                {Object.entries(labels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {Object.entries({
              namePrefix: "Name blank rows (prefix)",
              markup: "Markup on cost (%)",
              cost: "Cost (₹)",
              price: "Selling price (₹)",
              stock: "Stock",
              description: "Description",
            }).map(([k, v]) => (
              <Field
                key={k}
                name={v}
                value={common[k] ?? ""}
                set={(val) => change({ ...common, [k]: val })}
              />
            ))}
            <button
              className="bi-btn main"
              disabled={!selected.length}
              onClick={apply}
            >
              Apply to selected
            </button>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="bi-card">
          <Visibility value={status || "draft"} set={choose} />
          <h2>
            {selected.length} products · {files.length} photos
          </h2>
          <p>
            {[false,true].map(byLength => {
              const rows = selected.filter(r => !!measured(r) === byLength);
              const total = rows.flatMap(options).reduce((n,v) => n + (v.quantity || 0),0);
              return rows.length ? Number(total.toFixed(2)) + (byLength ? " m" : " pieces") : "";
            }).filter(Boolean).join(" · ")} · {invalid.length} need attention
          </p>
          <p>
            Saving uploads the selected photos to Cloudinary and creates stock.
            SKU previews are estimates. Final numbers are assigned on save.
            Unselected products stay in your local draft.
          </p>
        </div>
      )}
      {(step === 2 || step === 3) && (
        <>
          <label>
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) =>
                set(rows.map((r) => ({ ...r, selected: e.target.checked })))
              }
            />{" "}
            Select all {rows.length} products
          </label>
          {invalid.length > 0 && (
            <button
              onClick={() => jump(Math.floor(rows.indexOf(invalid[0]) / per))}
            >
              　Find first incomplete product →
            </button>
          )}
          <div className="bi-card">
            {shown.map((r, n) => {
              const i = n + start;
              return (
                <div className="bi-row" key={r.id}>
                  <input
                    type="checkbox"
                    aria-label={"Include product " + (i + 1)}
                    checked={r.selected}
                    onChange={(e) => update(i, { selected: e.target.checked })}
                  />
                  <Thumb photo={r.photos[0]} />
                  {step === 2 ? (
                    <>
                      {[
                        ["title", "Product name"],
                        ["colour", "Colour"],
                        ["cost", measured(r) ? "Cost / m (₹)" : "Cost (₹)"],
                        ["price", measured(r) ? "Price / m (₹)" : "Price (₹)"],
                        ["stock", measured(r) ? "Length (m)" : "Stock"],
                      ].map(([k, v]) =>
                        r.variants && ["colour", "stock"].includes(k) ? (
                          <span key={k}>
                            {k === "colour"
                              ? r.variants.length + " variants"
                              : options(r).reduce((s, v) => s + v.quantity, 0) +
                                (measured(r) ? " m" : " units")}
                          </span>
                        ) : k === "colour" ? (
                          <Choice
                            kind="colour"
                            key={k}
                            value={r.colour}
                            set={(colour) => update(i, { colour })}
                          />
                        ) : (
                          <Field
                            key={k}
                            name={v}
                            value={r[k]}
                            set={(val) => update(i, { [k]: val })}
                          />
                        ),
                      )}
                    </>
                  ) : (
                    <>
                      <b>{r.title || "Unnamed"}</b>
                      <span>
                        {labels[r.collections[0]]}
                        <br />
                        {estimate(r, i)}
                      </span>
                      <span>{r.photos.length} photos</span>
                      <b>₹{r.price}{measured(r) && " / m"}</b>
                      <span>{options(r).length} SKU</span>
                    </>
                  )}
                  <button
                    aria-label={"Edit product " + (i + 1)}
                    onClick={() => edit(i)}
                  >
                    <Pencil size={17} />
                  </button>
                  {step === 2 && i > 0 && (
                    <small>
                      <button
                        onClick={() => {
                          const {
                            category,
                            unstitchedType,
                            fabric,
                            embroidery,
                            hasEmbroidery,
                            techniques,
                            price,
                            cost,
                            collections,
                            online,
                            showroom,
                            description,
                            bottom,
                            dupatta,
                          } = rows[i - 1];
                          update(i, {
                            category,
                            unstitchedType,
                            fabric,
                            embroidery,
                            hasEmbroidery,
                            techniques,
                            price,
                            cost,
                            collections,
                            online,
                            showroom,
                            description,
                            bottom,
                            dupatta,
                          });
                        }}
                      >
                        Copy previous details
                      </button>
                    </small>
                  )}
                  {r.selected && issue(r) && <small>{issue(r)}</small>}
                </div>
              );
            })}
          </div>
          {pager}
          {editing !== null && (
            <Dialog close={() => edit(null)}>
              <h2>Edit product {editing + 1}</h2>
              <Editor row={rows[editing]} update={(v) => update(editing, v)} />
            </Dialog>
          )}
        </>
      )}
      {step === 4 && (
        <div className="bi-card" aria-live="polite">
          <h2>
            {busy
              ? "Uploading products"
              : waiting.length
                ? "Upload paused"
                : "Batch complete"}
          </h2>
          <p>
            {progress} of {files.length} photos uploaded · {done.length} of{" "}
            {selected.length} products{" "}
            {status === "draft" ? "saved as drafts" : status}
          </p>
          <progress max={files.length} value={progress} />
          {busy ? (
            <button
              onClick={() => {
                stop.current = true;
                say("Stopping after current products…");
              }}
            >
              Pause after current products
            </button>
          ) : waiting.length ? (
            <button className="bi-btn main" onClick={() => run(status)}>
              Retry unfinished products
            </button>
          ) : (
            <button className="bi-btn main" onClick={exit}>
              View products
            </button>
          )}
          {available && !busy && !waiting.length && (
            <button onClick={restore}>Continue unselected products</button>
          )}
          {waiting
            .filter((r) => r.error)
            .map((r) => (
              <div className="bi-line" key={r.id}>
                <b>{r.title}</b>
                <p role="alert">{r.error}</p>
                {!busy &&
                  r.photos
                    .filter((p) => !p.hash)
                    .slice(0, 1)
                    .map((p) => (
                      <Pick
                        key={p.id}
                        add={(list) => {
                          if (list.length !== 1)
                            throw Error("Choose one replacement.");
                          update(rows.indexOf(r), {
                            photos: r.photos.map((f) =>
                              f === p ? list[0] : f,
                            ),
                          });
                        }}
                      >
                        Replace {p.file.name}
                      </Pick>
                    ))}
              </div>
            ))}
          {done.map((r) => (
            <div key={r.id} className="bi-line">
              <span>{r.title}</span>
              <b>{r.done.skus.join(", ")}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
