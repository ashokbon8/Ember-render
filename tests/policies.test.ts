import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
test("Postgres migrations, RLS, consent, owner binding and session revocation", async () => {
  const db = new PGlite();
  const owner = randomUUID(),
    a = randomUUID(),
    b = randomUUID(),
    session = randomUUID(),
    key = randomBytes(32).toString("hex");
  const run = (q: string) => db.exec(q);
  const count = async (q: string) =>
    Number(
      (await db.query<{ n: number }>("select count(*) n from " + q)).rows[0].n,
    );
  const claims = (uid: string, aal = "aal1") =>
    JSON.stringify({
      sub: uid,
      aal,
      email: "test@example.invalid",
      session_id: session,
      amr: [
        {
          method: aal === "aal1" ? "password" : "totp",
          timestamp: Math.floor(Date.now() / 1000),
        },
      ],
    });
  const as = (uid: string, aal = "aal1") =>
    run(
      "reset role;set role authenticated;set test.claims='" +
        claims(uid, aal) +
        "'",
    );
  try {
    await run(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key, email text,email_confirmed_at timestamptz default now(),deleted_at timestamptz,banned_until timestamptz);
 create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz,created_at timestamptz default now());
 create table auth.mfa_factors(user_id uuid,factor_type text,status text);
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 insert into auth.users(id,email) values ('${owner}','test@example.invalid'),('${a}','a@example.invalid'),('${b}','b@example.invalid');
 insert into auth.sessions(id,user_id,aal)values('${session}','${owner}','aal2');
 insert into auth.mfa_factors values('${owner}','totp','verified');`);
    for (const file of ["0001_ember", "0002_owner", "0003_owner_password"])
      await run(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
    await run("set role anon");
    await assert.rejects(run("select * from ember_checkins"));
    await as(a);
    const entry = (uid: string) =>
      `insert into ember_checkins(user_id,local_date,timezone,stress_level) values('${uid}',current_date,'UTC',3)`;
    await assert.rejects(run(entry(a)));
    await run(
      `insert into ember_wellness_preferences(user_id,history_storage_enabled)values('${a}',true)`,
    );
    await run(entry(a));
    await run(
      entry(a) +
        " on conflict (user_id,local_date) do update set stress_level=5",
    );
    assert.equal(await count("ember_checkins where stress_level=5"), 1);
    await assert.rejects(run("update ember_checkins set mood=6"));
    await assert.rejects(
      run("update ember_checkins set journal_text='private'"),
    );
    await assert.rejects(run(`update ember_checkins set user_id='${b}'`));
    await run(
      "update ember_wellness_preferences set journal_storage_enabled=true;update ember_checkins set journal_text='private'",
    );
    const brief = `insert into ember_counselor_briefs(user_id,period_start,period_end,content) values('${a}',current_date,current_date,'[{"title":"Example","text":"Synthetic"}]')`;
    await run(brief);
    await assert.rejects(
      run("update ember_counselor_briefs set content='[{}]'"),
    );
    await run(
      "update ember_wellness_preferences set journal_storage_enabled=false,history_storage_enabled=false",
    );
    await assert.rejects(run(brief));
    await assert.rejects(run("update ember_checkins set energy=1"));
    await as(b);
    assert.equal(await count("ember_checkins"), 0);
    assert.equal(await count("ember_counselor_briefs"), 0);
    await assert.rejects(run(entry(a)));
    await run(
      "delete from ember_checkins;update ember_counselor_briefs set period_start=current_date",
    );
    await assert.rejects(run("select * from ember_private.owner_binding"));
    const rpc = `select public.ember_manage('${key}','overview')`;
    await assert.rejects(run(rpc));
    await as(owner, "aal2");
    await assert.rejects(run(rpc));
    const bind = `insert into ember_private.owner_binding (user_id,verified_email,gateway_sha256) values('${owner}','test@example.invalid',sha256(convert_to('${key}','UTF8')))`;
    await run("reset role;" + bind);
    await assert.rejects(run(bind.replace(owner, a)));
    await as(owner);
    await assert.rejects(run(rpc));
    await as(owner, "aal2");
    await run(rpc);
    await assert.rejects(run(rpc.replace(key, "wrong")));
    await assert.rejects(
      run(rpc.replace("'overview'", "'update','{\"media\":\"bad\"}'")),
    );
    assert.equal(await count("ember_checkins"), 0);
    await run(
      "reset role;update ember_private.owner_binding set password_login=true;update auth.sessions set aal='aal1'",
    );
    await as(owner);
    await assert.rejects(run(rpc));
    await run("reset role;delete from auth.mfa_factors");
    await as(owner);
    await run(rpc);
    await run("reset role;delete from auth.sessions");
    await as(owner, "aal2");
    await assert.rejects(run(rpc));
    await as(a);
    assert.equal(await count("ember_checkins"), 1);
    await run("select ember_erase(true)");
    assert.equal(await count("ember_checkins where journal_text is null"), 1);
    await run("select ember_erase(false)");
    assert.equal(await count("ember_checkins"), 0);
    assert.equal(await count("ember_counselor_briefs"), 0);
  } finally {
    await db.close();
  }
});
