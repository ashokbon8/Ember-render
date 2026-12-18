import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  days,
  localDate,
  radar,
  example,
  fresh,
  upsert,
  danger,
  dial,
  topic,
  problem,
  professional,
} from "../src/model";
test("14 local dates, confirmed tags, corrected evidence and missing days", () => {
  const s = fresh(true),
    end = localDate();
  assert.equal(s.entries.length, 14);
  assert.equal(radar(s.entries).match, false);
  const next = upsert(s.entries, example());
  const r = radar(next);
  assert.equal(r.match, true);
  assert.equal(r.previous.avg, "7.7");
  assert.equal(r.recent.avg, "5.2");
  assert.equal(next.length, 14);
  assert.equal(radar(next.filter((_, i) => i !== 11)).match, false);
  assert.equal(
    radar(upsert(next, { ...example(), confirmed_tags: [] })).match,
    false,
  );
  assert.equal(
    radar(upsert(next, { ...example(), sleep_hours: 5 })).match,
    false,
  );
  assert.equal(radar([example(), example(), example()]).match, false);
  assert.equal(radar([], end).points.filter((v) => v !== null).length, 0);
  assert.equal(radar(next, end).decline, true);
  assert.equal(days("2024-03-01", 2)[0], "2024-02-29");
  assert.equal(days("2025-01-01", 2)[0], "2024-12-31");
  assert.equal(fresh(false).entries.length, 0);
});
test("optional ratings, sleep, bedtime and reflections", () => {
  const b = blank();
  assert.ok(problem(b));
  for (const field of ["mood", "energy", "stress_level", "workload"]) {
    for (let n = 1; n <= 5; n++)
      assert.equal(problem({ ...b, [field]: n }), "");
    for (const n of [0, 1.5, 6]) assert.ok(problem({ ...b, [field]: n }));
  }
  for (const sleep_hours of [0, 24])
    assert.equal(problem({ ...b, sleep_hours }), "");
  for (const bedtime_local of ["00:00", "12:00", "23:59"])
    assert.equal(problem({ ...b, bedtime_local }), "");
  assert.ok(problem({ ...b, bedtime_local: "24:00" }));
  assert.ok(problem({ ...b, journal_text: "a".repeat(1501) }));
});
test("support and topic selection", () => {
  assert.equal(dial("+91" + professional, true), "tel:+919648134813");
  assert.equal(dial("+91" + professional), undefined);
  assert.equal(dial("[NEW_PHONE_NUMBER]", true), undefined);
  assert.equal(topic("How can I manage exam stress?"), "exam");
  assert.equal(danger("I feel tired"), false);
  const t = performance.now();
  for (let i = 0; i < 10000; i++)
    assert.equal(danger("I am in immediate danger"), true);
  console.log(
    "Local safety rule mean milliseconds, 10000 runs:",
    (performance.now() - t) / 10000,
  );
});
