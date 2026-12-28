const postalPatterns = {
  Canada: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
  USA: /^\d{5}(-\d{4})?$/,
  India: /^[1-9][0-9]{5}$/,
  UK: /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i,
  Australia: /^\d{4}$/,
  Germany: /^\d{5}$/,
  France: /^\d{5}$/,
  Other: /^.{2,12}$/,
};

export function validPostal(country, code) {
  if (
    typeof country !== "string" ||
    typeof code !== "string" ||
    !country.trim()
  )
    return false;
  const region = Object.keys(postalPatterns).find(
    (k) => k.toLowerCase() === country.trim().toLowerCase(),
  );
  return postalPatterns[region || "Other"].test(code.trim());
}
export function validPassword(password) {
  return (
    typeof password === "string" &&
    Buffer.byteLength(password) <= 72 &&
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)
  );
}
