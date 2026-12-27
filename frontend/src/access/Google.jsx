import React, { useEffect, useRef, useState } from "react";
import { api } from "../services/api";
let sdk;
function load() {
  if (window.google?.accounts?.id)
    return Promise.resolve(window.google.accounts.id);
  return (sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () =>
      window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject();
    script.onerror = reject;
    document.head.appendChild(script);
  }).catch(() => {
    sdk = null;
    throw Error("Google unavailable");
  }));
}
export default function Google({ onCredential }) {
  const ref = useRef(null),
    handler = useRef(onCredential);
  handler.current = onCredential;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true,
      observer;
    api
      .get("/auth/google-config")
      .then(async ({ data }) => {
        if (!live || !data.clientId) return;
        const gis = await load();
        if (!live) return;
        gis.initialize({
          client_id: data.clientId,
          auto_select: false,
          callback: (result) => {
            if (live) handler.current(result.credential);
          },
        });
        const target = ref.current;
        let renderedWidth = 0;
        function render() {
          const width = Math.min(target.clientWidth, 400);
          if (!live || !width || width === renderedWidth) return;
          renderedWidth = width;
          target.replaceChildren();
          gis.renderButton(target, {
            theme: "outline",
            size: "large",
            shape: "rectangular",
            text: "continue_with",
            width,
          });
        }
        render();
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(render);
          observer.observe(target);
        }
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, []);
  return failed ? (
    <p role="status">Google is unavailable. Continue with email.</p>
  ) : (
    <>
      <div className="ka-google" ref={ref} />
      <div className="ka-divider">Or continue with email</div>
    </>
  );
}
