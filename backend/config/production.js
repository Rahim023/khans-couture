import cors from "cors";

export function origins(env) {
  return (env.ALLOWED_ORIGINS || env.CLIENT_URL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function httpsOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value;
  } catch {
    return false;
  }
}

// Used by both the offline preflight and the server, before opening connections.
export function productionProblems(env) {
  const issues = [];
  const allowed = origins(env);
  if (!allowed.length || !allowed.every(httpsOrigin))
    issues.push(
      "ALLOWED_ORIGINS or CLIENT_URL must contain exact HTTPS origins",
    );
  if (!(env.JWT_SECRET?.trim().length >= 32))
    issues.push("JWT_SECRET must have at least 32 characters");
  if (env.ENABLE_DEMO_DATA === "true") issues.push("Disable ENABLE_DEMO_DATA");
  if (env.TRUST_PROXY_HOPS && !/^[0-9]$/.test(env.TRUST_PROXY_HOPS))
    issues.push("TRUST_PROXY_HOPS must be an integer from 0 through 9");
  return issues;
}

export function configureAccess(app, env) {
  if (env.NODE_ENV === "production") {
    const issues = productionProblems(env);
    if (issues.length) throw new Error(issues.join(". "));
    // Set only when the proxy chain is known and direct access is blocked.
    if (env.TRUST_PROXY_HOPS)
      app.set("trust proxy", Number(env.TRUST_PROXY_HOPS));
  }
  const allowed = origins(env);
  app.use("/api", (_req, res, next) => {
    // Only explicitly public handlers may opt back into caching.
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(
    cors({
      maxAge: 600,
      origin(origin, callback) {
        if (!origin || !allowed.length || allowed.includes(origin))
          return callback(null, true);
        callback(
          Object.assign(new Error("Origin not allowed"), { status: 403 }),
        );
      },
    }),
  );
}
