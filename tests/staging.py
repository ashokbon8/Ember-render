"""Optional, explicit integration against two NEW disposable students in a test project.
Run only on an authorized non-production Supabase instance with no existing test data.
No creation of Auth users, schema changes or owner provisioning.
"""

import os, httpx, unittest
from uuid import uuid4
from datetime import date


@unittest.skipUnless(
    os.getenv("EMBER_DISPOSABLE_TEST_PROJECT") == "yes",
    "No isolated test project selected",
)
class Integration(unittest.TestCase):
    def test_student_policies(self):
        url = os.environ["EMBER_TEST_URL"].rstrip("/")
        self.assertTrue(url.startswith("https://") and url.endswith(".supabase.co"))
        key = os.environ["EMBER_TEST_PUBLISHABLE_KEY"]
        self.assertTrue(key.startswith("sb_publishable_"))
        anon = {"apikey": key}
        root = url + "/rest/v1/"

        def login(name):
            with httpx.Client(timeout=10) as c:
                r = c.post(
                    url + "/auth/v1/token?grant_type=password",
                    headers=anon,
                    json=dict(
                        email=os.environ[name + "_EMAIL"],
                        password=os.environ[name + "_PASSWORD"],
                    ),
                )
                self.assertEqual(r.status_code, 200)
                payload = r.json()
                return payload["user"]["id"], {
                    **anon,
                    "Authorization": "Bearer " + payload["access_token"],
                }

        a, ha = login("EMBER_TEST_A")
        b, hb = login("EMBER_TEST_B")
        self.assertNotEqual(a, b)
        with httpx.Client(base_url=root, timeout=10) as c:
            t = "ember_checkins"
            p = "ember_wellness_preferences"
            for h in [ha, hb]:
                for table in [t, p, "ember_counselor_briefs"]:
                    r = c.get(table, headers=h)
                    self.assertEqual(r.status_code, 200)
                    self.assertTrue(
                        r.json() == [], "Requires clean disposable accounts"
                    )
            self.assertIn(c.get(t, headers=anon).status_code, [401, 403])
            key = str(uuid4())
            entry = dict(
                id=key,
                user_id=a,
                local_date=str(date.today()),
                timezone="UTC",
                stress_level=2,
            )
            self.assertEqual(c.post(t, headers=ha, json=entry).status_code, 403)
            self.assertEqual(
                c.post(
                    p, headers=ha, json=dict(user_id=a, history_storage_enabled=True)
                ).status_code,
                201,
            )
            try:
                self.assertEqual(c.post(t, headers=hb, json=entry).status_code, 403)
                self.assertEqual(
                    c.post(
                        t, headers=ha, json={**entry, "journal_text": "synthetic"}
                    ).status_code,
                    403,
                )
                self.assertEqual(c.post(t, headers=ha, json=entry).status_code, 201)
                self.assertEqual(
                    c.post(
                        t + "?on_conflict=user_id,local_date",
                        headers={**ha, "Prefer": "resolution=merge-duplicates"},
                        json={**entry, "stress_level": 5},
                    ).status_code,
                    201,
                )
                q = t + "?id=eq." + key
                self.assertEqual(c.get(q, headers=hb).json(), [])
                self.assertEqual(
                    c.patch(q, headers=ha, json=dict(user_id=b)).status_code, 403
                )
                self.assertEqual(
                    c.patch(
                        q,
                        headers={**hb, "Prefer": "return=representation"},
                        json=dict(stress_level=1),
                    ).json(),
                    [],
                )
                self.assertEqual(
                    c.delete(
                        q, headers={**hb, "Prefer": "return=representation"}
                    ).json(),
                    [],
                )
                self.assertEqual(
                    c.get(q + "&select=stress_level", headers=ha).json(),
                    [{"stress_level": 5}],
                )
                self.assertEqual(c.delete(q, headers=ha).status_code, 204)
                self.assertEqual(c.get(q, headers=ha).json(), [])
            finally:
                c.delete(t + "?id=eq." + key, headers=ha)
                c.delete(p + "?user_id=eq." + a, headers=ha)
                for h in (ha, hb):
                    c.post(url + "/auth/v1/logout?scope=local", headers=h)


if __name__ == "__main__":
    unittest.main()
