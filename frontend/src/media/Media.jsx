import { responsiveImage, retryOriginal } from "./images.mjs";
import React, { createContext, useContext, useEffect, useState } from "react";
import { publicApi } from "../services/api";
const Context = createContext({});
const backgrounds = ["journal", "review", "pass", "ceremony", "swatches"];
function validMedia(data) {
  return Object.fromEntries(Object.entries(data || {}).filter(([, list]) =>
    Array.isArray(list) && list.every(item => typeof item?.url === "string" && item.url)
  ));
}
export function MediaProvider({ children }) {
  const [media, set] = useState({});
  useEffect(() => {
    let revision = 0;
    function refresh() {
      const request = ++revision;
      publicApi
        .get("/website-media", { timeout: 8000 })
        .then(({ data }) => {
          if (request === revision && data && typeof data === "object")
            set(validMedia(data));
        })
        .catch(() => {});
    }
    const other = (e) => {
      if (e.key === "kc-media") refresh();
    };
    const here = (e) => {
      revision++;
      set(validMedia(e.detail));
    };
    refresh();
    window.addEventListener("storage", other);
    window.addEventListener("kc-media", here);
    window.addEventListener("focus", refresh);
    return () => {
      revision++;
      window.removeEventListener("storage", other);
      window.removeEventListener("kc-media", here);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    const style = document.documentElement.style;
    for (const key of backgrounds) {
      const item = media[key]?.[0];
      if (!media[key]) {
        style.removeProperty("--kc-bg-" + key);
        style.removeProperty("--kc-focus-" + key);
        continue;
      }
      style.setProperty(
        "--kc-bg-" + key,
        item ? 'url("' + item.url + '")' : "none",
      );
      if (item?.x != null)
        style.setProperty("--kc-focus-" + key, item.x + "% " + item.y + "%");
      else style.removeProperty("--kc-focus-" + key);
    }
  }, [media]);
  return <Context.Provider value={media}>{children}</Context.Provider>;
}
export function usePlacement(name) {
  return useContext(Context)[name];
}
export function SiteImage({ slot, src, alt = "", entry, style, ...props }) {
  const list = usePlacement(slot);
  const image = entry || list?.[0];
  if (list && !image) return null;
  const fallback = image?.local || src;
  const original = image?.url || src;
  const isHero = slot === "hero" || slot === "heroMobile";
  const isLogo = slot === "logo" || slot === "mark";
  const delivery = isLogo ? { src: original } : responsiveImage(original, isHero ? "hero" : "editorial");
  return (
    <img
      loading={isHero || isLogo ? "eager" : "lazy"}
      decoding="async"
      {...props}
      {...delivery}
      alt={image?.alt ?? (image && !image.local ? "" : alt)}
      style={{
        ...style,
        ...(image?.x != null
          ? { objectPosition: image.x + "% " + image.y + "%" }
          : {}),
      }}
      onError={(e) => {
        const el = e.currentTarget;
        if (retryOriginal(el, original)) return;
        if (fallback && el.getAttribute("src") !== fallback) el.src = fallback;
        else if (props.onError) props.onError(e);
      }}
    />
  );
}
export function Hero() {
  const [mobile, set] = useState(() => matchMedia("(max-width:800px)").matches);
  useEffect(() => {
    const m = matchMedia("(max-width:800px)");
    const onChange = () => set(m.matches);
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
  }, []);
  return (
    <SiteImage
      slot={mobile ? "heroMobile" : "hero"}
      src="/kc/hero.webp"
      alt="Burgundy suit with intricate gold embroidery and a sheer dupatta"
      fetchpriority="high"
    />
  );
}
