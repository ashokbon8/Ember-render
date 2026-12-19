import re
import secrets
import time
from uuid import UUID
from urllib.parse import quote
from fastapi import APIRouter, Request, Response, HTTPException
from fastapi.responses import RedirectResponse
from .contracts import Credentials, Password, Challenge, Recovery
from . import security as sec

router = APIRouter(prefix="/api/auth")


def strong(password):
    if len(password) < 10:
        sec.deny(422)


@router.post("/login")
async def login(data: Credentials, request: Request, response: Response):
    if data.owner and not sec.ADMIN:
        sec.audit_event("owner-denied")
        sec.deny()
    payload = await sec.supa(
        "POST",
        "/auth/v1/token?grant_type=password",
        dict(email=data.email, password=data.password),
    )
    s = await sec.build_session(payload, "mfa" if data.owner else "student")
    if data.owner:
        if not sec.eligible(s):
            sec.audit_event("owner-denied")
            sec.deny()
        factors = [
            f["id"]
            for f in payload["user"].get("factors", [])
            if f.get("status") == "verified" and f.get("factor_type") == "totp"
        ]
        if sec.OWNER_MODE == "password":
            if factors:
                sec.deny()
            s.purpose = "admin"
            s.mfa = time.time()
            sec.sessions[s.sid] = s
            try:
                await sec.manage(s, "overview")
            except Exception:
                sec.sessions.pop(s.sid, None)
                raise
            sec.issue(request, response, s)
            sec.audit_event("owner-password-approved")
            return {"verified": True}
        enrollment = {}
        if factors:
            s.factor_id = factors[0]
        else:
            setup = sec.OWNER_SETUP_CODE
            if (
                len(setup) < 40
                or not data.owner_setup_code
                or not secrets.compare_digest(data.owner_setup_code.encode(), setup.encode())
            ):
                sec.deny()
            sec.limit(("owner-enrollment", s.user_id), 3)
            enrolled = await sec.supa(
                "POST", "/auth/v1/factors", {"factor_type": "totp"}, s.access
            )
            s.factor_id = str(UUID(enrolled["id"]))
            secret = enrolled["totp"]["secret"]
            if not re.fullmatch(r"[A-Z2-7]{16,128}", secret):
                sec.deny()
            enrollment["authenticator_key"] = secret
        sec.issue(request, response, s)
        return {"factor": s.factor_id, **enrollment}
    sec.issue(request, response, s)
    return {}


@router.post("/mfa")
async def mfa(data: Challenge, request: Request, response: Response):
    current = await sec.current(request, "mfa")
    if not sec.eligible(current) or str(data.factor) != current.factor_id:
        sec.audit_event("mfa-denied")
        sec.deny()
    try:
        path = "/auth/v1/factors/" + str(data.factor)
        challenge = await sec.supa("POST", path + "/challenge", {}, current.access)
        verified = await sec.supa(
            "POST",
            path + "/verify",
            dict(challenge_id=challenge["id"], code=data.code),
            current.access,
        )
        s = await sec.build_session(verified, "admin")
        if (
            not sec.eligible(s)
            or s.claims.get("aal") != "aal2"
            or not sec.unexpired(current, time.time())
            or sec.sessions.get(current.sid) is not current
        ):
            sec.deny()
        s.mfa = time.time()
        sec.sessions[s.sid] = s
        try:
            await sec.manage(s, "mfa")
        except Exception:
            sec.sessions.pop(s.sid, None)
            raise
        sec.issue(request, response, s)
        sec.audit_event("mfa-approved")
        return {}
    except Exception:
        sec.audit_event("mfa-denied")
        raise


@router.post("/signup")
@router.post("/recover")
async def signup_or_recovery(request: Request):
    signup = request.url.path.endswith("/signup")
    data = await request.json()
    if signup:
        d = Credentials.model_validate(data)
        strong(d.password)
        payload = {"email": d.email, "password": d.password}
    else:
        payload = Recovery.model_validate(data).model_dump()
    try:
        await sec.supa(
            "POST",
            "/auth/v1/"
            + ("signup" if signup else "recover")
            + "?redirect_to="
            + quote(sec.BASE, safe=""),
            payload,
        )
    except HTTPException as e:
        if e.status_code not in (400, 401, 403):
            raise
    return {"requested": True}


@router.get("/confirm")
async def confirm(token_hash: str, type: str, request: Request):
    if type not in ("recovery", "signup", "email") or len(token_hash) > 256:
        sec.deny(400)
    values = await sec.supa(
        "POST", "/auth/v1/verify", dict(type=type, token_hash=token_hash)
    )
    r = RedirectResponse(
        "/#/new-password" if type == "recovery" else "/#/check-in", 303
    )
    sec.issue(
        request,
        r,
        await sec.build_session(
            values, "recovery" if type == "recovery" else "student"
        ),
    )
    return r


@router.post("/password")
async def password(data: Password, request: Request, response: Response):
    s = await sec.current(request, "recovery")
    strong(data.password)
    await sec.supa("PUT", "/auth/v1/user", {"password": data.password}, s.access)
    return await logout(request, response)


@router.post("/logout")
async def logout(request: Request, response: Response):
    s = sec.sessions.pop(request.cookies.get(sec.COOKIE), None)
    response.delete_cookie(
        sec.COOKIE, path="/", secure=not sec.LOCAL, httponly=True, samesite="strict"
    )
    if s:
        sec.audit_event("session-revoked")
        try:
            await sec.supa("POST", "/auth/v1/logout?scope=local", {}, s.access)
        except HTTPException as exc:
            if exc.status_code != 401:
                raise
    return {}
