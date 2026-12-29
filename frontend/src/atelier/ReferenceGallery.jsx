import React, { useEffect, useRef, useState } from "react";
import { Download, X, ZoomIn, ZoomOut } from "lucide-react";
import { api } from "../services/api";
import "./references.css";

function Picture({ path, label, full = false, filename, onSelect }) {
  const [url, setUrl] = useState(""),
    [retry, reload] = useState(0),
    [zoom, toggle] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    let object;
    setUrl("");
    api
      .get(path + (full ? "" : "?thumb=1"), {
        responseType: "blob",
        signal: abort.signal,
        timeout: 30000,
      })
      .then(({ data }) => {
        if (abort.signal.aborted) return;
        if (data.type !== "image/jpeg") throw Error();
        object = URL.createObjectURL(data);
        setUrl(object);
      })
      .catch(() => {
        if (!abort.signal.aborted) setUrl("failed");
      });
    return () => {
      abort.abort();
      if (object) URL.revokeObjectURL(object);
    };
  }, [path, full, retry]);
  if (url === "failed")
    return (
      <button type="button" onClick={() => reload(retry + 1)}>
        Retry {label}
      </button>
    );
  if (!url) return <span role="status">Loading {label}…</span>;
  if (!full)
    return (
      <button type="button" onClick={onSelect}>
        <img src={url} alt={label} />
        <span>{label}</span>
      </button>
    );
  return (
    <>
      <div className="kc-ref-tools">
        <button type="button" onClick={() => toggle(!zoom)}>
          {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}{" "}
          {zoom ? "Fit" : "Zoom"}
        </button>
        <a href={url} download={filename}>
          <Download size={17} /> Download
        </a>
      </div>
      <div className="kc-ref-image">
        <img src={url} alt={label} className={zoom ? "enlarged" : ""} />
      </div>
    </>
  );
}

export default function ReferenceGallery({ photos, reference, admin = false }) {
  const dialog = useRef(null),
    [active, select] = useState(null);
  if (!photos?.length) return null;
  const path = (i) =>
    (admin ? "/admin/atelier" : "") +
    "/enquiries/" +
    encodeURIComponent(reference) +
    "/photos/" +
    i;
  const label = (i) =>
    (photos[i].group === "colour" ? "Colour" : "Design") + " " + (i + 1);
  return (
    <section className="kc-refs">
      <h3>Reference gallery · {photos.length}</h3>
      <div className="kc-ref-grid">
        {photos.map((p, i) => (
          <Picture
            key={path(i)}
            label={label(i)}
            path={path(i)}
            onSelect={() => {
              select(i);
              dialog.current.showModal();
            }}
          />
        ))}
      </div>
      <dialog
        ref={dialog}
        aria-label="Reference photo"
        onCancel={(e) => e.stopPropagation()}
        onClose={() => select(null)}
      >
        {active !== null && (
          <>
            <div className="kc-ref-title">
              <span>
                {label(active)} ·{" "}
                {new Date(photos[active].at).toLocaleDateString("en-GB")}
              </span>
              <button
                type="button"
                aria-label="Close photo"
                onClick={() => dialog.current.close()}
              >
                <X />
              </button>
            </div>
            <Picture
              full
              key={path(active)}
              path={path(active)}
              label={label(active)}
              filename={reference + "-" + label(active) + ".jpg"}
            />
          </>
        )}
      </dialog>
    </section>
  );
}
