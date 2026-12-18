import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { editorialFor, validateEditorial, matchesPeriod } from "../src/lib/games/editorial.ts";
import { adoptLocalJournal, loadJournal, saveEntry, runEntry } from "../src/lib/events/event-journal.ts";
import { copyPlan, prepareCueSheet, prepareUpdate, cacheCueSheet, guestPlans } from "../src/lib/events/cuesheets.ts";

const game = { id: "balance", name: "밸런스", source: "official", allocatedDuration: 15 };
const blank = { fit: "", tips: [], trends: [], shows: [], collections: [] };

test("관리자가 직접 지운 기록은 기본 콘텐츠로 되돌리지 않는다", () => {
  assert.ok(editorialFor(game).tips.length);
  assert.deepEqual(editorialFor({ ...game, editorial: blank }), blank);
  assert.equal(editorialFor({ ...game, source: "custom" }).trends.length, 0);
});
test("유행 기간은 여러 시대에 걸칠 수 있고 방송 연도는 나중에 편집할 수 있다", () => {
  const show = { program: "모임 이야기", season: "", episode: "", year: "", note: "" };
  const period = { period: "두 번째 유행", start: "2008", end: "2013", note: "" };
  const guide = validateEditorial({ ...blank, trends: [period], shows: [show], collections: ["모음", "모음"] });
  assert.equal(guide.collections.length, 1);
  assert.equal(matchesPeriod(guide, "2000"), true);
  assert.equal(matchesPeriod(guide, "2010"), true);
  assert.equal(matchesPeriod(guide, "aired"), false);
  assert.equal(matchesPeriod({ ...guide, shows: [{ ...show, year: "2025" }] }, "2020"), true);
  assert.throws(() => validateEditorial({ ...guide, trends: [{ ...period, end: "2007" }] }));
  assert.throws(() => validateEditorial({ ...guide, shows: [{ ...show, year: "12" }] }));
  assert.throws(() => validateEditorial({ ...guide, tips: [" "] }));
});

const values = new Map();
const storage = {
  get length() {
    return values.size;
  },
  key: (i) => [...values.keys()][i],
  getItem: (k) => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, v),
  removeItem: (k) => values.delete(k),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
globalThis.window = { crypto: { randomUUID }, localStorage: storage };
const input = {
  name: "워크숍",
  people: 22,
  mode: "team",
  place: "room",
  targetMinutes: 30,
  games: [game],
  scheduledFor: "2026-12-28",
};

test("행사 복제는 새 ID를 부여하고 일정·소유자·메모를 분리한다", async () => {
  const plan = prepareCueSheet(input);
  const copy = copyPlan({ ...plan, ownerId: "owner", cloudRevision: 8 });
  assert.notEqual(copy.id, plan.id);
  assert.notEqual(copy.games[0].planItemId, plan.games[0].planItemId);
  assert.equal(copy.scheduledFor, undefined);
  assert.equal(copy.ownerId, undefined);
  assert.equal(copy.cloudRevision, undefined);
  const note = { key: "overview", revision: 0, body: { kind: "overview", memo: "준비", review: "" } };
  await saveEntry(plan, note, true);
  assert.equal((await loadJournal(copy)).entries.length, 0);
  await assert.rejects(saveEntry(plan, note, true));
  adoptLocalJournal({ ...plan, ownerId: "owner" });
  assert.equal((await loadJournal(plan)).entries.length, 0);
  assert.ok(storage.getItem("recplus.notes.v1.owner." + plan.id + ".overview"));
});
test("플랜 변경·보관·복원과 별도로 회차별 완료 기록을 보존한다", async () => {
  const plan = prepareCueSheet(input);
  const run = runEntry(plan, ["completed"], [{ name: "1조", score: 20 }], randomUUID());
  await saveEntry(plan, run, true);
  await saveEntry(plan, runEntry(plan, ["skipped"], [], randomUUID()), true);
  const edited = prepareUpdate({ ...plan, name: "봄 소풍", games: [] });
  cacheCueSheet({ ...edited, archivedAt: new Date().toISOString() });
  assert.equal(guestPlans().length, 0);
  assert.equal(guestPlans(true).length, 1);
  cacheCueSheet(edited);
  assert.equal(guestPlans().length, 1);
  const { entries } = await loadJournal(edited);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.find((e) => e.key === run.key).body, run.body);
});
