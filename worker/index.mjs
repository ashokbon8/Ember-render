// Site requests arrive through the private Sites dispatch layer. Its identity
// headers are trusted only on that deployment, never on a public custom server.
const critical = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
const json = (body, status = 200) =>
  Response.json(body, { status, headers: critical });
const deny = (status = 403) => json({ error: "Access unavailable." }, status);
const allowed = new Map([
  ["/api/auth/login", "POST"],
  ["/api/auth/mfa", "POST"],
  ["/api/auth/logout", "POST"],
  ["/api/admin/overview", "GET"],
  ["/api/admin/resources", "PATCH"],
]);
function ownerOrigin(env) {
  const url = env.EMBER_ADMIN_ORIGIN;
  if (!url || !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url)) return "";
  return url;
}
async function ownerRequest(req, url, origin) {
  // This list excludes all student endpoints. No incoming authorization,
  // platform identity, or unrelated cookies are ever relayed.
  if (!origin || !allowed.has(url.pathname)) return deny();
  if (req.method !== allowed.get(url.pathname) || url.search) return deny(405);
  const headers = new Headers({ "X-Ember": "1" });
  const cookie = req.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)(__Host-ember=[a-zA-Z0-9_-]{40,128})(?:;|$)/);
  if (cookie) headers.set("Cookie", cookie[1]);
  let body;
  if (req.method !== "GET") {
    if (
      req.headers.get("Origin") !== url.origin ||
      req.headers.get("X-Ember") !== "1" ||
      req.headers.get("Content-Type")?.split(";")[0] !== "application/json"
    )
      return deny();
    if (Number(req.headers.get("Content-Length")) > 8192) return deny(413);
    body = await req.text();
    if (body.length > 8192) return deny(413);
    if (url.pathname === "/api/auth/login" && JSON.parse(body)?.owner !== true)
      return deny();
    headers.set("Origin", url.origin);
    headers.set("Content-Type", "application/json");
  }
  const remote = await fetch(origin + url.pathname, {
    method: req.method,
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(14000),
  });
  if (!remote.ok)
    return deny(
      [401, 403, 422, 429].includes(remote.status) ? remote.status : 503,
    );
  if (!remote.headers.get("content-type")?.startsWith("application/json"))
    return deny(503);
  const result = json(await remote.json());
  const cookieHeader = remote.headers.get("set-cookie");
  if (
    cookieHeader &&
    /^__Host-ember=(?:[A-Za-z0-9_-]{40,128}|"");/.test(cookieHeader) &&
    /; Secure(?:;|$)/i.test(cookieHeader) &&
    /; HttpOnly(?:;|$)/i.test(cookieHeader) &&
    /; SameSite=Strict(?:;|$)/i.test(cookieHeader) &&
    /; Path=\/(?:;|$)/i.test(cookieHeader) &&
    !/domain=/i.test(cookieHeader)
  )
    result.headers.set("Set-Cookie", cookieHeader);
  return result;
}
async function handleApi(req, env = {}) {
  const url = new URL(req.url);
  const id = req.headers.get("oai-authenticated-user-id")?.trim();
  if (!id) return deny(401);
  const edgeSite = req.headers.get("sec-fetch-site");
  if (edgeSite && edgeSite !== "same-origin" && edgeSite !== "none")
    return deny();
  const origin = ownerOrigin(env);
  if (["/api/site/register", "/api/site/login"].includes(url.pathname)) {
    if (
      req.method !== "POST" ||
      req.headers.get("Origin") !== url.origin ||
      req.headers.get("X-Ember") !== "1" ||
      !req.headers.get("Content-Type")?.startsWith("application/json")
    )
      return deny();
    try {
      return await studentLogin(
        req,
        env.DB,
        id,
        url.pathname.endsWith("register"),
      );
    } catch {
      return deny(503);
    }
  }
  if (url.pathname === "/api/config" && req.method === "GET") {
    const defaults = {
      cloud: false,
      admin: false,
      ai: false,
      deletion: false,
      resources: {},
    };
    if (origin) {
      try {
        const r = await fetch(origin + "/api/config", {
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        });
        if (r.ok) {
          const c = await r.json();
          defaults.admin = c.cloud === true && c.admin === true;
          defaults.resources = c.resources || {};
        }
      } catch {
        /* owner access stays disabled */
      }
    }
    return json(defaults);
  }
  try {
    return await ownerRequest(req, url, origin);
  } catch {
    return deny(503);
  }
}

function serve(req, assets) {
  const path = new URL(req.url).pathname;
  if (!["GET", "HEAD"].includes(req.method)) return deny(405);
  const file = Object.hasOwn(assets, path)
    ? assets[path]
    : path.includes(".")
      ? null
      : assets["/index.html"];
  if (!file) return deny(404);
  const [mime, payload] = file;
  const headers = new Headers({ ...critical, "Content-Type": mime });
  if (mime.startsWith("text/html")) {
    headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self'; img-src 'self' blob: data:; worker-src 'self'; form-action 'self'",
    );
  } else if (mime === "application/zip") {
    headers.set(
      "Content-Disposition",
      'attachment; filename="ember-project.zip"',
    );
  } else if (path.startsWith("/assets/"))
    headers.set("Cache-Control", "private, max-age=86400, immutable");
  else if (path !== "/sw.js")
    headers.set("Cache-Control", "private, max-age=1800");
  const raw = atob(payload);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  const size = bytes.length;
  headers.set("Content-Length", String(size));
  headers.set("Accept-Ranges", "bytes");
  const range = req.headers.get("Range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const from = Number(range[1]),
      to = range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (from > to)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    headers.set("Content-Range", "bytes " + from + "-" + to + "/" + size);
    headers.set("Content-Length", String(to - from + 1));
    return new Response(
      req.method === "HEAD" ? null : bytes.subarray(from, to + 1),
      { status: 206, headers },
    );
  }
  return new Response(req.method === "HEAD" ? null : bytes, { headers });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (/^\/api(?:\/|$)/i.test(path)) return handleApi(request, env);
    return serve(request, assets);
  },
};
// The deployment builder replaces this empty table with the Vite output.
const assets = {};

// The platform owns the outer session. This extra password protects the
// student workspace for that visitor and grants no privileges on the gateway.
async function studentLogin(req, db, id, register) {
  const raw = await req.text();
  if (raw.length > 2048) return deny(413);
  const { email, password } = JSON.parse(raw);
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128 ||
    typeof email !== "string" ||
    email.length > 254 ||
    !/^\S+@\S+\.\S+$/.test(email)
  )
    return deny(422);
  const enc = new TextEncoder();
  const hex = (b) =>
    Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
      "",
    );
  const digest = async (s) =>
    hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const uid = await digest(id);
  const address = await digest(uid + ":" + email.trim().toLowerCase());
  // These Worker-owned tables are independent of the Supabase migrations.
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS student_keys (uid TEXT PRIMARY KEY,address TEXT NOT NULL,salt TEXT NOT NULL,verifier TEXT NOT NULL)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS attempts (uid TEXT PRIMARY KEY,period INTEGER,n INTEGER)",
    ),
  ]);
  const bucket = Math.floor(Date.now() / 600000);
  const attempt = await db
    .prepare(
      "INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(uid) DO UPDATE SET n=CASE WHEN period=excluded.period THEN n+1 ELSE 1 END,period=excluded.period RETURNING n",
    )
    .bind(uid, bucket)
    .first();
  if (attempt.n > 12) return deny(429);
  const row = await db
    .prepare("SELECT address,salt,verifier FROM student_keys WHERE uid=?")
    .bind(uid)
    .first();
  const salt = row?.salt || hex(crypto.getRandomValues(new Uint8Array(24)));
  let bytes = enc.encode(password);
  // Six sequential rounds within the Workers per-call iteration limit.
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, [
      "deriveBits",
    ]);
    bytes = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: enc.encode(salt + ":" + i),
          iterations: 100000,
          hash: "SHA-256",
        },
        key,
        256,
      ),
    );
  }
  const verifier = hex(bytes);
  if (register) {
    if (row) return deny();
    const result = await db
      .prepare("INSERT OR IGNORE INTO student_keys VALUES(?,?,?,?)")
      .bind(uid, address, salt, verifier)
      .run();
    if (result.meta.changes !== 1) return deny();
  } else {
    let diff = 0;
    for (let i = 0; i < 64; i++)
      diff |= verifier.charCodeAt(i) ^ (row?.verifier.charCodeAt(i) || 0);
    if (diff || row?.address !== address) return deny();
  }
  return json({ verified: true });
}
