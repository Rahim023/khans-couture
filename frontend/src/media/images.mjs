// Only change unsigned, versioned original Cloudinary image delivery URLs.
// Leave signed, already-transformed, local and third-party assets untouched.
export function cloudImage(source, width) {
  if (typeof source !== "string" || !Number.isInteger(width) || width < 1 || width > 2400)
    return source;
  const match = source.match(/^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)(v\d+\/[^?#]+\.(?:jpe?g|png|webp|avif))$/i);
  if (!match) return source;
  return match[1] + "c_limit,w_" + width + ",f_auto,q_auto:good/" + match[2];
}

export function responsiveImage(source, kind = "card") {
  const profiles = {
    card: { widths: [240, 360, 540, 720, 960], sizes: "(max-width: 650px) 48vw, (max-width: 1100px) 30vw, 25vw", fallback: 540 },
    detail: { widths: [480, 768, 1200, 1600], sizes: "(max-width: 800px) 100vw, 50vw", fallback: 1200 },
    thumb: { widths: [96, 160, 240], sizes: "120px", fallback: 160 },
    hero: { widths: [480, 768, 1200, 1600, 1920], sizes: "100vw", fallback: 1200 },
    editorial: { widths: [480, 720, 1080, 1440], sizes: "(max-width: 800px) 100vw, 50vw", fallback: 720 },
  };
  const { widths, sizes, fallback } = profiles[kind] || profiles.card;
  const src = cloudImage(source, fallback);
  if (src === source) return { src };
  return {
    src,
    srcSet: widths.map(w => cloudImage(source, w) + " " + w + "w").join(", "),
    sizes,
  };
}

// A Cloudinary account can restrict unsigned transformations. Fall back to
// the unmodified asset before treating it as missing.
export function retryOriginal(el, source) {
  if (!source || !el.getAttribute("srcset")) return false;
  el.removeAttribute("srcset");
  el.removeAttribute("sizes");
  el.src = source;
  return true;
}
