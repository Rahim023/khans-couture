// Accept bounded, single-frame baseline JPEGs produced by the review canvas.
// Strip metadata and reject extra payloads, unexpected markers and large dimensions.
export function reviewPhoto(input) {
  if (input === undefined || input === "") return "";
  const prefix = "data:image/jpeg;base64,";
  if (
    typeof input !== "string" ||
    input.length > 94000 ||
    !input.startsWith(prefix)
  )
    return null;
  const data = Buffer.from(input.slice(prefix.length), "base64");
  if (
    data.length < 30 ||
    data[0] !== 255 ||
    data[1] !== 216 ||
    data.at(-2) !== 255 ||
    data.at(-1) !== 217
  )
    return null;
  const parts = [data.subarray(0, 2)];
  let frame = false,
    quant = false,
    huffman = false;
  for (let i = 2; i + 4 < data.length;) {
    if (data[i] !== 255) return null;
    const marker = data[i + 1],
      length = data.readUInt16BE(i + 2),
      end = i + 2 + length;
    if (length < 2 || end >= data.length - 2) return null;
    if (marker === 192) {
      if (frame || length < 11 || data[i + 4] !== 8) return null;
      for (const d of [data.readUInt16BE(i + 5), data.readUInt16BE(i + 7)])
        if (!d || d > 1200) return null;
      frame = true;
    } else if (marker === 219) quant = true;
    else if (marker === 196) huffman = true;
    else if (marker === 218) {
      if (!frame || !quant || !huffman) return null;
      for (let j = end; j < data.length - 2; j++)
        if (data[j] === 255 && data[++j] !== 0) return null;
      parts.push(data.subarray(i));
      return prefix + Buffer.concat(parts).toString("base64");
    } else if ((marker >= 224 && marker <= 239) || marker === 254) {
      i = end;
      continue;
    } else return null;
    parts.push(data.subarray(i, end));
    i = end;
  }
  return null;
}
