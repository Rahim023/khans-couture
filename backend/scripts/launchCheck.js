// Offline preflight for the production configuration. Never print supplied values.
import "dotenv/config";

const env = process.env;
const problems = [];
function check(ok, field) {
  if (!ok) problems.push(field);
}
function origin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value;
  } catch {
    return false;
  }
}

check(env.NODE_ENV === "production", "NODE_ENV must be production");
check(
  env.KC_INVENTORY_MODE === "postgres",
  "KC_INVENTORY_MODE must be postgres for shared stock",
);
check(/^mongodb(\+srv)?:\/\/.+/.test(env.MONGO_URL), "MONGO_URL");
check(/^postgres(ql)?:\/\/.+/.test(env.DATABASE_URL), "DATABASE_URL");
check(
  env.JWT_SECRET?.trim().length >= 32,
  "JWT_SECRET should have at least 32 characters",
);
check(env.ENABLE_DEMO_DATA !== "true", "Disable ENABLE_DEMO_DATA");
check(
  (env.ALLOWED_ORIGINS || env.CLIENT_URL || "")
    .split(",")
    .every((s) => origin(s.trim())),
  "ALLOWED_ORIGINS or CLIENT_URL must contain HTTPS origins without paths or trailing slashes",
);
check(
  /^[\w-]+\.apps\.googleusercontent\.com$/.test(
    env.GOOGLE_CLIENT_ID || env.google_client_ID,
  ),
  "GOOGLE_CLIENT_ID",
);
for (const key of [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "EMAIL_HOST",
  "EMAIL_USER",
  "EMAIL_FROM",
  "EMAIL_PASS",
]) {
  check(env[key]?.trim(), key);
}
const port = Number(env.EMAIL_PORT);
check(Number.isInteger(port) && port > 0 && port <= 65535, "EMAIL_PORT");
if (port === 465)
  check(env.EMAIL_SECURE === "true", "Use EMAIL_SECURE=true on port 465");
if (port === 587)
  check(env.EMAIL_SECURE !== "true", "Use EMAIL_SECURE=false on port 587");
if (problems.length) {
  for (const problem of problems) console.error("Check " + problem);
  process.exitCode = 1;
} else {
  console.log(
    "Configuration checks passed. Service connectivity and delivery still need live tests.",
  );
}
