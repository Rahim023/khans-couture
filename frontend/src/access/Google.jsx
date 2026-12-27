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
    let live = true;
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
        gis.renderButton(ref.current, {
          theme: "outline",
          size: "large",
          shape: "rectangular",
          text: "continue_with",
          width: Math.min(ref.current.clientWidth, 400),
        });
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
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
