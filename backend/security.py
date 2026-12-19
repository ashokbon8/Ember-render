"""Single-process demonstration gateway. No tokens are supplied to the frontend."""

import asyncio, logging, os, re, secrets, time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from uuid import UUID
from urllib.parse import urlparse
import jwt, httpx
from fastapi import HTTPException, Request, Response
from dotenv import load_dotenv

load_dotenv()
get = os.getenv
BASE = (get("APP_BASE_URL") or get("RENDER_EXTERNAL_URL") or "http://localhost:8000").rstrip("/")
URL = get("SUPABASE_URL", "").rstrip("/")
KEY = get("SUPABASE_PUBLISHABLE_KEY", "")
DELETE_KEY = get("SUPABASE_SECRET_KEY", "")
GEMINI = get("GEMINI_API_KEY", "")
EMAIL = get("EMBER_ADMIN_EMAIL", "").strip().lower()
UID = get("EMBER_ADMIN_USER_ID", "")
PROOF = get("EMBER_ADMIN_GATEWAY_SECRET", "")
LOCAL = urlparse(BASE).hostname in ("127.0.0.1", "localhost")
CLOUD = bool(
    get("DEMO_MODE", "true").lower() == "false"
    and (LOCAL or BASE.startswith("https://"))
    and re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", URL)
    and re.fullmatch(r"sb_publishable_[\w-]{16,}", KEY)
)
try:
    bound_id = str(UUID(UID)) == UID
except ValueError:
    bound_id = False
OWNER_MODE = get("EMBER_OWNER_LOGIN", "totp")
OWNER_SETUP_CODE = get("EMBER_OWNER_SETUP_CODE", "")
ADMIN = bool(
    OWNER_MODE in ("password", "totp")
    and CLOUD
    and bound_id
    and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", EMAIL)
    and len(PROOF) >= 40
    and (
        OWNER_MODE == "password"
        or get("EMBER_ADMIN_REQUIRE_MFA", "true").lower() == "true"
    )
)
COOKIE = "ember" if LOCAL else "__Host-ember"
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
audit = logging.getLogger("ember.authorization")


def deny(code=403):
    raise HTTPException(code, "Unavailable")


def audit_event(event):
    audit.warning("%s %s", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), event)


@dataclass(repr=False)
class Session:
    access: str
    refresh: str
    user_id: str
    email: str
    confirmed: bool
    claims: dict
    purpose: str
    sid: str = field(default_factory=lambda: secrets.token_urlsafe(40))
    created: float = field(default_factory=time.time)
    last: float = field(default_factory=time.time)
    mfa: float = 0
    factor_id: str | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


sessions: dict[str, Session] = {}
buckets = defaultdict(deque)


def limit(key, n):
    now = time.time()
    if len(buckets) > 5000:
        for k in list(buckets):
            if not buckets[k] or buckets[k][-1] < now - 60:
                del buckets[k]
        if len(buckets) > 5000:
            deny(429)
    bucket = buckets[key]
    while bucket and bucket[0] < now - 60:
        bucket.popleft()
    if len(bucket) >= n:
        deny(429)
    bucket.append(now)


def unexpired(s, now):
    return (
        now - s.created < 8 * 3600
        and (s.purpose != "admin" or now - s.last < 900)
        and (s.purpose not in ("recovery", "mfa") or now - s.created < 600)
    )


async def supa(method, path, data=None, token=None, secret=False, prefer=None):
    if not CLOUD:
        deny(503)
    if secret and (
        not DELETE_KEY.startswith("sb_secret_")
        or method != "DELETE"
        or not re.fullmatch("/auth/v1/admin/users/[a-f0-9-]{36}", path)
    ):
        deny()
    headers = {"apikey": DELETE_KEY if secret else KEY}
    if token:
        headers["Authorization"] = "Bearer " + token
    if prefer:
        headers["Prefer"] = prefer
    async with httpx.AsyncClient(timeout=8) as c:
        r = await c.request(method, URL + path, headers=headers, json=data)
    if r.status_code >= 300:
        deny(r.status_code if r.status_code in (401, 403, 429) else 400)
    return r.json() if r.content else None


async def db(s: Session, method, resource, data=None):
    return await supa(
        method,
        "/rest/v1/" + resource,
        data,
        s.access,
        prefer="resolution=merge-duplicates,return=representation"
        if "on_conflict=" in resource
        else "return=representation",
    )


async def verify_access(token):
    # Verify asymmetric signatures and registered claims, then recheck current Auth state.
    try:
        h = jwt.get_unverified_header(token)
        if h.get("alg") not in ("RS256", "ES256") or not h.get("kid"):
            deny(401)
        keys = await supa("GET", "/auth/v1/.well-known/jwks.json")
        jwk = next(
            k
            for k in keys["keys"]
            if k["kid"] == h["kid"] and k.get("alg", h["alg"]) == h["alg"]
        )
        claims = jwt.decode(
            token,
            jwt.PyJWK.from_dict(jwk).key,
            algorithms=[h["alg"]],
            audience="authenticated",
            issuer=URL + "/auth/v1",
            options={"require": ["sub", "iss", "aud", "exp", "session_id"]},
        )
        uid = str(UUID(claims["sub"]))
        user = await supa("GET", "/auth/v1/user", token=token)
        if (
            user["id"] != uid
            or not user.get("email_confirmed_at")
            or user.get("is_anonymous")
        ):
            deny(401)
        if user.get("email", "").lower() != claims.get("email", "").lower():
            deny(401)
        return claims, user
    except (jwt.PyJWTError, StopIteration, ValueError, TypeError, KeyError):
        deny(401)


async def build_session(payload, purpose="student"):
    c, u = await verify_access(payload["access_token"])
    return Session(
        payload["access_token"],
        payload["refresh_token"],
        u["id"],
        u["email"].lower(),
        bool(u["email_confirmed_at"]),
        c,
        purpose,
    )


def issue(req: Request, response: Response, s: Session):
    sessions.pop(req.cookies.get(COOKIE), None)
    now = time.time()
    for sid in list(sessions):
        if not unexpired(sessions[sid], now):
            sessions.pop(sid, None)
    sessions[s.sid] = s
    response.set_cookie(
        COOKIE, s.sid, httponly=True, secure=not LOCAL, samesite="strict", path="/"
    )


async def current(req: Request, purpose="student"):
    sid = req.cookies.get(COOKIE)
    s = sessions.get(sid)
    if not s or not unexpired(s, time.time()):
        sessions.pop(sid, None)
        deny(401)
    if s.purpose != purpose:
        deny()
    async with s.lock:
        if s.claims.get("exp", 0) <= time.time() + 30:
            if purpose != "student":
                deny(401)
            refreshed = await supa(
                "POST",
                "/auth/v1/token?grant_type=refresh_token",
                {"refresh_token": s.refresh},
            )
            new = await build_session(refreshed)
            if (
                new.user_id != s.user_id
                or new.claims["session_id"] != s.claims["session_id"]
            ):
                deny(401)
            s.access, s.refresh, s.claims = new.access, new.refresh, new.claims
        claims, u = await verify_access(s.access)
        if (
            u["id"] != s.user_id
            or u["email"].lower() != s.email
            or sessions.get(sid) is not s
        ):
            deny(401)
        s.claims = claims
        if purpose != "admin":
            s.last = time.time()
        return s


async def student(req: Request):
    return await current(req)


def eligible(s):
    return (
        ADMIN
        and s.email == EMAIL
        and s.user_id == UID
        and s.confirmed
        and s.claims.get("sub") == UID
        and s.claims.get("email", "").lower() == EMAIL
    )


def owner_check(s, sensitive=False):
    now = time.time()
    if not (
        eligible(s)
        and s.purpose == "admin"
        and sessions.get(s.sid) is s
        and unexpired(s, now)
        and (
            (OWNER_MODE == "totp" and s.claims.get("aal") == "aal2")
            or (
                OWNER_MODE == "password"
                and s.claims.get("aal") == "aal1"
                and any(a.get("method") == "password" for a in s.claims.get("amr", []))
            )
        )
        and s.mfa > 0
        and (not sensitive or now - s.mfa < 300)
    ):
        deny()


async def manage(s, op, settings=None):
    owner_check(s, op == "update")
    result = await db(
        s,
        "POST",
        "rpc/ember_manage",
        dict(proof=PROOF, operation=op, settings=settings),
    )
    owner_check(s, op == "update")
    s.last = time.time()
    return result


async def owner(req):
    try:
        s = await current(req, "admin")
        await manage(s, "overview")
        audit_event("owner-authorized")
        return s
    except Exception:
        audit_event("owner-denied")
        raise
