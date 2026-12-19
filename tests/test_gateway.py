import os, time, json, unittest, asyncio
from unittest.mock import patch, AsyncMock
from datetime import date
from uuid import uuid4
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from cryptography.hazmat.primitives.asymmetric import ec
import jwt

os.environ["DEMO_MODE"] = "true"
from backend import contracts as ct, security as sec
from backend.server import app, stream


class Gateway(unittest.TestCase):
    def setUp(self):
        sec.buckets.clear()
        sec.sessions.clear()
        self.client = TestClient(app)
        self.headers = {"origin": sec.BASE, "x-ember": "1"}

    def post(self, path, data):
        return self.client.post("/api/" + path, json=data, headers=self.headers)

    def test_unauthenticated_and_csrf(self):
        self.assertFalse(self.client.get("/api/config").json()["cloud"])
        self.assertEqual(self.client.get("/api/checkins").status_code, 401)
        self.assertEqual(self.client.get("/api/admin/overview").status_code, 401)
        self.assertEqual(
            self.client.request(
                "DELETE", "/api/admin/nested/path", headers=self.headers, json={}
            ).status_code,
            401,
        )
        self.assertEqual(self.client.post("/api/checkin", json={}).status_code, 403)
        self.assertEqual(
            self.post(
                "auth/login",
                dict(email="test@example.invalid", password="redacted", admin=True),
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.get("/api/admin/overview").headers["cache-control"], "no-store"
        )
        self.assertEqual(
            self.post(
                "auth/login", dict(email="test@example.invalid", password="redacted")
            ).status_code,
            503,
        )

    def test_unconfigured_owner_denied_before_password_request(self):
        with patch.object(sec, "ADMIN", False), patch.object(sec, "supa") as auth:
            result = self.post(
                "auth/login",
                dict(
                    email="owner@example.invalid", password="synthetic-only", owner=True
                ),
            )
            self.assertEqual(result.status_code, 403)
            auth.assert_not_called()

    def test_owner_mfa_is_bound_to_verified_factor(self):
        uid, email = str(uuid4()), "owner@example.invalid"
        factor = str(uuid4())
        claims = dict(
            sub=uid,
            email=email,
            session_id=str(uuid4()),
            exp=time.time() + 900,
            aal="aal1",
        )
        user = dict(
            id=uid,
            email=email,
            email_confirmed_at="verified",
            factors=[dict(id=factor, status="verified", factor_type="totp")],
        )
        result = dict(access_token="test", refresh_token="test", user=user)

        def identity(token):
            return {**claims, "aal": "aal2" if token == "mfa" else "aal1"}, user

        with (
            patch.multiple(sec, UID=uid, EMAIL=email, ADMIN=True),
            patch.object(sec, "verify_access", side_effect=identity),
            patch.object(
                sec,
                "supa",
                side_effect=[
                    result,
                    {"id": "challenge"},
                    {**result, "access_token": "mfa"},
                    {},
                ],
            ) as remote,
            patch.object(
                sec, "db", return_value={"users": 3, "resources": {}, "logs": []}
            ),
        ):
            res = self.post(
                "auth/login", dict(email=email, password="synthetic-only", owner=True)
            )
            self.assertEqual(res.json(), {"factor": factor})
            first = self.client.cookies.get(sec.COOKIE)
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 403)
            mismatch = self.post("auth/mfa", dict(factor=str(uuid4()), code="123456"))
            self.assertEqual(mismatch.status_code, 403)
            self.assertEqual(remote.call_count, 1)
            ok = self.post("auth/mfa", dict(factor=factor, code="123456"))
            self.assertEqual(ok.status_code, 200)
            self.assertNotIn(first, sec.sessions)
            self.assertEqual(self.client.get("/api/admin/overview").json()["users"], 3)
            issued = self.client.cookies.get(sec.COOKIE)
            self.assertEqual(self.post("auth/logout", {}).status_code, 200)
            self.client.cookies.set(sec.COOKIE, issued)
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 401)

    def test_first_owner_enrollment_requires_setup_code_and_grants_no_admin_session(self):
        uid, email, factor = str(uuid4()), "owner@example.invalid", str(uuid4())
        claims = dict(sub=uid, email=email, exp=time.time() + 900, aal="aal1")
        user = dict(id=uid, email=email, email_confirmed_at="verified", factors=[])
        password_login = dict(access_token="test", refresh_token="test", user=user)
        setup_code = "test-bootstrap-code-for-owner-enrollment-only"
        totp_key = "ABCDEFGHIJKLMNOP234567"

        with (
            patch.multiple(sec, UID=uid, EMAIL=email, ADMIN=True,
                           OWNER_MODE="totp", OWNER_SETUP_CODE=setup_code),
            patch.object(sec, "verify_access", return_value=(claims, user)),
            patch.object(sec, "supa", side_effect=[
                password_login, password_login,
                {"id": factor, "totp": {"secret": totp_key}},
            ]) as remote,
        ):
            data = dict(email=email, password="synthetic-only", owner=True)
            self.assertEqual(self.post("auth/login", data).status_code, 403)
            self.assertEqual(remote.call_count, 1)
            res = self.post("auth/login", {**data, "owner_setup_code": setup_code})
            self.assertEqual(res.json(), {"factor": factor, "authenticator_key": totp_key})
            self.assertEqual(res.headers["cache-control"], "no-store")
            remote.assert_awaited_with(
                "POST", "/auth/v1/factors", {"factor_type": "totp"}, "test"
            )
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 403)

    def test_password_owner(self):
        uid, email = str(uuid4()), "owner@example.invalid"
        claims = dict(
            sub=uid,
            email=email,
            aal="aal1",
            amr=[{"method": "password"}],
            exp=time.time() + 600,
        )
        user = dict(id=uid, email=email, email_confirmed_at="yes", factors=[])
        with (
            patch.multiple(
                sec, UID=uid, EMAIL=email, ADMIN=True, OWNER_MODE="password"
            ),
            patch.object(sec, "verify_access", return_value=(claims, user)),
            patch.object(
                sec,
                "supa",
                return_value=dict(access_token="test", refresh_token="test", user=user),
            ),
            patch.object(sec, "db", return_value={"users": 1}),
        ):
            credentials = dict(email=email, password="synthetic-only", owner=True)
            self.assertEqual(
                self.post("auth/login", credentials).json(), {"verified": True}
            )
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 200)
            user["factors"] = [
                dict(id=str(uuid4()), status="verified", factor_type="totp")
            ]
            self.assertEqual(self.post("auth/login", credentials).status_code, 403)

    def test_private_and_safety(self):
        text = "An entirely private test question."
        res = self.post("suggestions", dict(text=text, role="owner"))
        self.assertEqual(res.status_code, 422)
        self.assertNotIn(text, res.text)
        self.assertEqual(
            self.post("suggestions", dict(text=text, consent=False)).status_code, 403
        )
        with patch("backend.security.supa", new_callable=AsyncMock) as vendor:
            self.assertTrue(
                self.post(
                    "suggestions", dict(text="I am in immediate danger", consent=True)
                ).json()["urgent"]
            )
            self.assertTrue(self.post("safety", dict(synthetic=True)).json()["urgent"])
            self.assertFalse(
                self.post("safety", dict(text="I am tired")).json()["urgent"]
            )
            vendor.assert_not_called()

    def test_demo(self):
        d = self.client.get("/api/demo?end=2025-02-01").json()
        records = d["entries"]
        r = dict(entries=records, end="2025-02-01")
        self.assertFalse(self.post("radar", r).json()["match"])
        records[-1] = d["sample"]
        result = self.post("radar", r).json()
        self.assertTrue(result["match"])
        self.assertEqual([result[k]["avg"] for k in ("previous", "recent")], [7.7, 5.2])
        self.assertNotIn("hostel", self.post("brief", r).text)

    def test_models(self):
        b = dict(timezone="Asia/Kolkata", local_date="2026-01-01")
        for v in [1, 2, 3, 4, 5]:
            ct.Entry(**b, stress_level=v)
        for v in [-1, 0, 6, True, 2.5, "1"]:
            with self.assertRaises(ValidationError):
                ct.Entry(**b, stress_level=v)
        for extra in [
            {},
            {"journal_text": "x" * 1501},
            {"sleep_hours": 24.5},
            {"bedtime_local": "24:00"},
            {"stress_level": 1, "user_id": str(uuid4())},
        ]:
            with self.assertRaises(ValidationError):
                ct.Entry(**b, **extra)
        for extra in [
            dict(media="https://example.invalid"),
            dict(phone="[NEW_PHONE_NUMBER]"),
            dict(verified=True),
        ]:
            with self.assertRaises(ValidationError):
                ct.Resources(**extra)
        for v in [0, 24]:
            ct.Entry(**b, sleep_hours=v)

    def test_owner_requires_every_condition(self):
        uid, email = str(uuid4()), "owner@example.invalid"

        def make():
            s = sec.Session(
                "",
                "",
                uid,
                email,
                True,
                {"aal": "aal2", "sub": uid, "email": email},
                "admin",
                mfa=time.time(),
            )
            sec.sessions[s.sid] = s
            return s

        with self.assertRaises(HTTPException):
            sec.owner_check(make())
        with patch.multiple(sec, ADMIN=True, EMAIL=email, UID=uid):
            sec.owner_check(make())
            for k, v in [
                ("purpose", "student"),
                ("user_id", str(uuid4())),
                ("email", "x@example.invalid"),
                ("confirmed", False),
                ("last", time.time() - 901),
                ("created", time.time() - 30000),
                ("mfa", time.time() - 305),
            ]:
                s = make()
                setattr(s, k, v)
                with self.assertRaises(HTTPException):
                    sec.owner_check(s, True)
            s = make()
            s.claims["aal"] = "aal1"
            with self.assertRaises(HTTPException):
                sec.owner_check(s)
            s = make()
            sec.sessions.pop(s.sid)
            with self.assertRaises(HTTPException):
                sec.owner_check(s)
            s = make()
            self.client.cookies.set(sec.COOKIE, s.sid)
            with patch.object(sec, "supa", new_callable=AsyncMock):
                self.assertEqual(self.post("auth/logout", {}).status_code, 200)
            self.assertNotIn(s.sid, sec.sessions)
            self.client.cookies.set(sec.COOKIE, s.sid)
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 401)

    def test_verified_claims(self):
        key = ec.generate_private_key(ec.SECP256R1())
        pub = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(key.public_key())) | {
            "kid": "test",
            "alg": "ES256",
        }
        user = dict(
            id=str(uuid4()), email="a@example.invalid", email_confirmed_at="date"
        )
        data = dict(
            sub=user["id"],
            email=user["email"],
            iss=sec.URL + "/auth/v1",
            aud="authenticated",
            exp=time.time() + 60,
            session_id=str(uuid4()),
        )

        async def vendor(method, path, **kw):
            return {"keys": [pub]} if "jwks" in path else user

        def validate(changes, sign=key):
            token = jwt.encode(
                data | changes, sign, algorithm="ES256", headers={"kid": "test"}
            )
            return asyncio.run(sec.verify_access(token))

        with patch.object(sec, "supa", vendor):
            self.assertEqual(validate({})[1], user)
            for change in [
                dict(exp=1),
                dict(iss="invalid"),
                dict(aud="invalid"),
                dict(email="changed@example.invalid"),
            ]:
                with self.assertRaises(HTTPException):
                    validate(change)
            with self.assertRaises(HTTPException):
                validate({}, ec.generate_private_key(ec.SECP256R1()))

    def test_streaming_confirmation(self):
        async def run(entry):
            return [
                json.loads(frame[6:])["event"] async for frame in stream(None, entry)
            ]

        e = ct.demo(date.today())["sample"]
        with (
            patch("backend.server.save", new_callable=AsyncMock) as save,
            patch("backend.server.history", new_callable=AsyncMock, return_value=[]),
        ):
            save.return_value = e.model_dump(mode="json")
            self.assertEqual(
                asyncio.run(run(e)), ["safety", "saved", "radar", "suggestion", "done"]
            )
            save.side_effect = RuntimeError()
            self.assertEqual(asyncio.run(run(e)), ["safety", "error", "done"])
            e.journal_text = "I am in immediate danger"
            self.assertEqual(asyncio.run(run(e)), ["safety", "done"])

    def test_limit(self):
        for i in range(12):
            sec.limit("test", 12)
        with self.assertRaises(HTTPException):
            sec.limit("test", 12)
