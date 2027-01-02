import {ask} from "../components/Confirm";
import React, { useState, useEffect, useRef } from "react";
import {
  ImagePlus,
  Upload,
  ArrowLeft,
  ArrowRight,
  Monitor,
  Tablet,
  Smartphone,
  History,
  Search,
  X,
  Check,
  Archive,
  Trash2,
} from "lucide-react";
import { api } from "../services/api";
import "./media.css";

const endpoint = "/website-media/library";
function Thumb({ image, placement }) {
  if (!image) return <span className="wm-empty">No image</span>;
  return (
    <img
      loading="lazy"
      src={image.url}
      alt={image.name}
      style={
        placement?.x != null
          ? { objectPosition: placement.x + "% " + placement.y + "%" }
          : undefined
      }
      onError={(e) => {
        if (image.local && e.currentTarget.getAttribute("src") !== image.local)
          e.currentTarget.src = image.local;
      }}
    />
  );
}
function Drawer({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="wm-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="wm-row wm-head">
        <h3>{title}</h3>
        <button aria-label="Close editor" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function WebsiteMedia() {
  const [doc, set] = useState(),
    [group, select] = useState("Homepage"),
    [key, edit] = useState(""),
    [items, change] = useState([]),
    [index, focus] = useState(0),
    [panel, view] = useState("Edit"),
    [screen, resize] = useState(0),
    [query, search] = useState(""),
    [destination, sendTo] = useState("hero"),
    [busy, lock] = useState(false),
    [notice, tell] = useState(""),
    [error, fail] = useState("");
  const file = useRef();
  async function request(action, params = {}) {
    if (busy) return;
    lock(true);
    fail("");
    tell("");
    try {
      let response;
      if (action === "load") response = await api.get(endpoint);
      else if (action === "upload") {
        const form = new FormData();
        form.append("photo", params.file);
        response = await api.post("/website-media/upload", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else
        response = await api.put(endpoint, {
          action,
          revision: doc.revision,
          key,
          ...params,
        });
      const data = response.data;
      set(data);
      if (action === "publish") {
        window.dispatchEvent(
          new CustomEvent("kc-media", {
            detail: (await api.get("/website-media")).data,
          }),
        );
        try {
          localStorage.setItem("kc-media", Date.now().toString());
        } catch {}
        tell("Published. The website now uses this version.");
        edit("");
      } else if (action === "upload") {
        const a = data.library.at(-1);
        if (key) choose(a);
        else {
          select("Media library");
          search("");
        }
        tell("Uploaded to the library.");
      } else if (action === "discard") {
        edit("");
        tell("Draft discarded.");
      } else if (action === "draft") {
        change(data.slots.find((s) => s.key === key).draft);
        view("Edit");
        tell("Draft saved. Publish when ready.");
      } else if (action !== "load") tell("Library updated.");
    } catch (e) {
      fail(
        e.response?.data?.message ||
          "Could not confirm the change. Reload to check the library.",
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    request("load");
  }, []);
  const status = (
    <>
      {error && (
        <div role="alert">
          {error}{" "}
          <button
            onClick={() => {
              edit("");
              request("load");
            }}
          >
            Reload
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
  if (!doc)
    return (
      <section className="wm">
        {status}
        {busy && "Loading website media…"}
      </section>
    );
  const slot = doc.slots.find((s) => s.key === key);
  const gallery = slot?.multiple;
  const image = (id) => doc.library.find((a) => a.id === id);
  const current = items[index];
  const dirty =
    slot && JSON.stringify(items) !== JSON.stringify(slot.draft ?? slot.live);
  const using = (id, type) =>
    doc.slots.filter((s) => s[type]?.some((i) => i.id === id));
  function open(s, next = s.draft ?? s.live) {
    edit(s.key);
    change(next);
    focus(0);
    resize(s.key === "heroMobile" ? 2 : 0);
    view("Edit");
    search("");
    tell("");
    fail("");
  }
  async function close() {
    if (!busy && (!dirty || await ask("Any changes since the last save will be lost.", "Discard edits", "Discard changes?"))) edit("");
  }
  function choose(a) {
    const next = [...items];
    next[index] = { id: a.id };
    change(next);
    view("Edit");
    search("");
  }
  function update(fields) {
    change(items.map((p, i) => (i === index ? { ...p, ...fields } : p)));
  }
  function shift(d) {
    const next = [...items];
    next.splice(index + d, 0, ...next.splice(index, 1));
    change(next);
    focus(index + d);
  }
  const upload = (
    <label className="wm-btn">
      <Upload /> Upload image
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > 8388608) return fail("Choose an image up to 8 MB.");
          request("upload", { file: f });
        }}
      />
    </label>
  );
  const archived = group === "Archive" && !slot;
  function library() {
    const list = doc.library
      .filter(
        (a) =>
          !!a.archived === archived &&
          [a.name, ...using(a.id, "live").map((s) => s.label)]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      )
      .reverse();
    return (
      <>
        <div className="wm-row">
          <label className="wm-search">
            <Search />
            <input
              type="search" aria-label="Search photos or placements" placeholder="Search photos or placements"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {query&&<button className="kc-filter-reset" onClick={()=>search("")}>Clear search</button>}
          {!archived && upload}
        </div>
        {!list.length && <p>No matching photos.</p>}
        <div className="wm-grid">
          {list.map((a) => {
            const live = using(a.id, "live"),
              drafts = using(a.id, "draft"),
              old = doc.slots.filter((s) =>
                s.history.some((h) => h.items.some((i) => i.id === a.id)),
              );
            return (
              <article key={a.id}>
                <a
                  className="wm-thumb"
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Thumb image={a} />
                </a>
                <div className="wm-info">
                  <strong>{a.name}</strong>
                  <small>
                    {a.original
                      ? "Original"
                      : new Date(a.uploadedAt).toLocaleDateString()}{" "}
                    {a.width && (
                      <>
                        · {a.width} × {a.height} · {Math.ceil(a.bytes / 1024)}{" "}
                        KB
                      </>
                    )}
                  </small>
                  <p>
                    {live.length
                      ? "Live · " + live.map((s) => s.label).join(", ")
                      : "Not on a live page"}
                  </p>
                  {!!drafts.length && (
                    <small>
                      Draft · {drafts.map((s) => s.label).join(", ")}
                    </small>
                  )}
                  {!!old.length && (
                    <small>
                      Previously used · {old.map((s) => s.label).join(", ")}
                    </small>
                  )}
                  <div className="wm-row">
                    {archived ? (
                      <>
                        {!a.deleting && (
                          <button
                            onClick={() => request("restore", { id: a.id })}
                          >
                            Restore
                          </button>
                        )}
                        {!a.original && (
                          <button
                            onClick={async () =>
                              await ask(
                                "Permanently delete this archived upload from Cloudinary? Previous versions using it cannot be restored.", "Delete forever", "Delete this image?",
                              ) && request("delete", { id: a.id })
                            }
                          >
                            <Trash2 />
                            {a.deleting ? "Retry deletion" : "Delete forever"}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          className="wm-primary"
                          onClick={() => {
                            if (slot) return choose(a);
                            const dest = doc.slots.find(
                              (s) => s.key === destination,
                            );
                            const next = dest.draft ?? dest.live;
                            if (dest.multiple && next.length >= 24)
                              return fail(
                                "Open the gallery to replace a photo first.",
                              );
                            open(
                              dest,
                              dest.multiple
                                ? [...next, { id: a.id }]
                                : [{ id: a.id }],
                            );
                          }}
                        >
                          Use image
                        </button>
                        {!slot && !live.length && !drafts.length && (
                          <button
                            onClick={() => request("archive", { id: a.id })}
                          >
                            <Archive /> Archive
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </>
    );
  }
  return (
    <section className="wm">
      <fieldset disabled={busy}>
        <div className="wm-row">
          <div>
            <strong>
              {doc.library.length} photos　 ·　 {doc.slots.length} positions　
              ·　 {doc.slots.filter((s) => s.draft).length} drafts
            </strong>
          </div>
          <button onClick={() => request("load")}>Reload</button>
        </div>
        <nav>
          {[
            ...new Set(doc.slots.map((s) => s.group)),
            "Media library",
            "Archive",
          ].map((g) => (
            <button
              key={g}
              aria-pressed={g === group}
              onClick={() => {
                select(g);
                search("");
                tell("");
              }}
            >
              {g}
            </button>
          ))}
        </nav>
        {!slot && status}
        {group === "Media library" && (
          <label className="wm-target">
            Use a photo in{" "}
            <select
              value={destination}
              onChange={(e) => sendTo(e.target.value)}
            >
              {doc.slots.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.group} · {s.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {group === "Media library" || group === "Archive" ? (
          library()
        ) : (
          <>
            <p>
              Live images · Select a position to change its photo or browse
              previous versions.
            </p>
            <div className="wm-grid">
              {doc.slots
                .filter((s) => s.group === group)
                .map((s) => (
                  <article key={s.key}>
                    <button
                      className="wm-thumb"
                      aria-label={"Edit " + s.label}
                      onClick={() => open(s)}
                    >
                      <Thumb
                        image={image(s.live[0]?.id)}
                        placement={s.live[0]}
                      />
                    </button>
                    <div className="wm-info">
                      <small>
                        {s.live.length ? "Live" : "Empty"}
                        {s.draft ? " · Draft saved" : ""}
                      </small>
                      <strong>{s.label}</strong>
                      <p>
                        {s.live.map((i) => image(i.id)?.name).join(" · ") ||
                          "No image in use"}
                      </p>
                      <div className="wm-row">
                        <button onClick={() => open(s)}>
                          <ImagePlus /> {s.draft ? "Edit draft" : "Edit"}
                        </button>
                        <button
                          onClick={() => {
                            open(s);
                            view("History");
                          }}
                        >
                          <History /> History
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
            </div>
          </>
        )}
      </fieldset>
      {slot && (
        <Drawer title={slot.label} close={close}>
          <fieldset disabled={busy}>
            <nav>
              {["Edit", "Library", "History"].map((t) => (
                <button
                  key={t}
                  aria-pressed={panel === t}
                  onClick={() => {
                    view(t);
                    search("");
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
            {status}
            {panel === "Library" ? (
              library()
            ) : panel === "History" ? (
              <>
                <p>Choose a version to preview. Publish to make it live.</p>
                {[
                  { label: "Original", items: slot.initial },
                  { label: "Live now", items: slot.live },
                  ...slot.history,
                ].map((h, i) => {
                  const missing = h.items.some(
                    (p) => !image(p.id) || image(p.id).archived,
                  );
                  return (
                    <div className="wm-version" key={i}>
                      <div>
                        {h.items.map((p, j) => (
                          <Thumb key={j} image={image(p.id)} placement={p} />
                        ))}
                        {!h.items.length && "No image"}
                      </div>
                      <span>
                        {h.label ||
                          "Replaced " + new Date(h.at).toLocaleString()}
                      </span>
                      <button
                        disabled={missing}
                        onClick={() => open(slot, h.items)}
                      >
                        {missing ? "Archived or deleted" : "Use version"}
                      </button>
                    </div>
                  );
                })}
              </>
            ) : (
              <>
                <div className="wm-row">
                  <div className="wm-devices">
                    {[Monitor, Tablet, Smartphone].map((Icon, i) => (
                      <button
                        aria-pressed={screen === i}
                        key={i}
                        onClick={() => resize(i)}
                        aria-label={["Desktop", "Tablet", "Mobile"][i]}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                  <small>
                    Crop preview · {["Desktop", "Tablet", "Mobile"][screen]}
                  </small>
                </div>
                <div className="wm-canvas">
                  <div
                    style={{
                      aspectRatio: [slot.ratio, "4/3", "4/5"][screen],
                      width: ["100%", "65%", "38%"][screen],
                    }}
                  >
                    <Thumb image={image(current?.id)} placement={current} />
                  </div>
                </div>
                {gallery && (
                  <div className="wm-strip">
                    {items.map((p, i) => (
                      <button
                        key={i}
                        aria-pressed={index === i}
                        aria-label={"Photo " + (i + 1)}
                        onClick={() => focus(i)}
                      >
                        <Thumb image={image(p.id)} />
                      </button>
                    ))}
                    {items.length < 24 && (
                      <button
                        onClick={() => {
                          focus(items.length);
                          view("Library");
                        }}
                      >
                        + Add
                      </button>
                    )}
                  </div>
                )}
                <div className="wm-row">
                  <button onClick={() => view("Library")}>
                    <ImagePlus />
                    {current ? "Replace" : "Add image"}
                  </button>
                  {upload}
                  {gallery && current && (
                    <>
                      <button
                        aria-label="Move left"
                        disabled={!index}
                        onClick={() => shift(-1)}
                      >
                        <ArrowLeft />
                      </button>
                      <button
                        aria-label="Move right"
                        disabled={index === items.length - 1}
                        onClick={() => shift(1)}
                      >
                        <ArrowRight />
                      </button>
                    </>
                  )}
                  {current && (
                    <button
                      onClick={() => {
                        change(items.filter((_, i) => i !== index));
                        focus(0);
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                {current && slot.key !== "swatches" && (
                  <div className="wm-fields">
                    {["x", "y"].map((axis) => (
                      <label key={axis}>
                        {axis === "x" ? "Horizontal" : "Vertical"} focus
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={current[axis] ?? 50}
                          onChange={(e) =>
                            update({
                              x: current.x ?? 50,
                              y: current.y ?? 50,
                              [axis]: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    ))}
                    <label>
                      {key === "storyGallery"
                        ? "Image description and caption"
                        : "Image description"}
                      <input
                        type="text"
                        maxLength="180"
                        value={current.alt ?? ""}
                        onChange={(e) => update({ alt: e.target.value })}
                      />
                    </label>
                  </div>
                )}
                <div className="wm-row wm-actions">
                  {slot.draft && (
                    <button onClick={() => request("discard")}>
                      Discard draft
                    </button>
                  )}
                  <button
                    disabled={!dirty}
                    onClick={() => request("draft", { items })}
                  >
                    Save draft
                  </button>
                  <button
                    className="wm-primary"
                    disabled={!slot.draft || dirty}
                    onClick={() => request("publish")}
                  >
                    <Check />
                    Publish
                  </button>
                </div>
              </>
            )}
          </fieldset>
        </Drawer>
      )}
    </section>
  );
}
