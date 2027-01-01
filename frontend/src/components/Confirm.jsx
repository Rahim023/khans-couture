import React from "react";
import { createRoot } from "react-dom/client";
import { X } from "lucide-react";
import "./documents.css";

export function ask(
  message,
  action = "Continue",
  title = "Confirm your choice",
  notice = false,
) {
  const node = document.createElement("div");
  document.body.appendChild(node);
  const root = createRoot(node);
  return new Promise((resolve) => {
    const finish = (ok) => {
      node.querySelector("dialog")?.close();
      root.unmount();
      node.remove();
      resolve(ok);
    };
    root.render(
      <dialog
        className="couture-dialog kc-question"
        ref={(d) => {
          if (d && !d.open) d.showModal();
        }}
        aria-label={title}
        onCancel={(e) => {
          e.preventDefault();
          finish(false);
        }}
      >
        <header>
          <small>KHAN’S COUTURE</small>
          <button
            type="button"
            aria-label="Close"
            onClick={() => finish(false)}
          >
            <X size={18} />
          </button>
        </header>
        <h2>{title}</h2>
        <p>{message}</p>
        <footer>
          {!notice && (
            <button type="button" onClick={() => finish(false)}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className="kc-affirm"
            onClick={() => finish(true)}
          >
            {action}
          </button>
        </footer>
      </dialog>,
    );
  });
}
