export async function preparePhoto(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a JPEG, PNG or WebP up to 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    for (const side of [1100, 900, 720, 540, 400, 280]) {
      const scale = Math.min(
        1,
        side / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(scale * image.naturalWidth));
      canvas.height = Math.max(1, Math.round(scale * image.naturalHeight));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/jpeg", 0.84);
      if (src.startsWith("data:image/jpeg;base64,") && src.length < 92000)
        return src;
    }
    throw Error();
  } catch {
    throw Error("Could not read this photo. Try a different image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
