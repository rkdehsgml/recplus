// Run with Node 24 from web/
import test from "node:test";
import assert from "node:assert/strict";
import { generatedFallbackGames as catalog } from "../src/data/generated-game-catalog.ts";
import { fitsCurrentConditions, recommendGames, replaceGame } from "../src/engine/recommend.ts";
import { publicPrompt, standings } from "../src/lib/events/audience.ts";
import { saveCueSheet, updateCueSheet, loadCueSheets } from "../src/lib/events/cuesheets.ts";

const input = { place: "hall", people: 40, mode: "both", targetMinutes: 60 };
const plan = recommendGames(catalog, input);
const index = plan.findIndex(g => g.playMode === "team");
const slot = plan[index];
const alternative = catalog.find(g => fitsCurrentConditions(g, { ...input, mode: "team" })
  && !plan.some(other => other.id === g.id));

test("40명 행사에서 선택한 한 게임만 바꾸고 시간과 진행 방식을 유지", () => {
  assert.ok(slot && alternative);
  const next = replaceGame(plan, index, alternative);
  assert.equal(next[index].id, alternative.id);
  assert.equal(next[index].allocatedDuration, slot.allocatedDuration);
  assert.equal(next[index].playMode, slot.playMode);
  assert.equal(next.length, plan.length);
  plan.forEach((entry, i) => { if (i !== index) assert.equal(next[i], entry); });
});

test("중복, 다른 진행 방식, 잘못된 위치 거부", () => {
  assert.equal(replaceGame(plan, index, plan[0]), plan);
  assert.equal(replaceGame(plan, index, { ...alternative, mode: "personal" }), plan);
  assert.equal(replaceGame(plan, -1, alternative), plan);
});

test("장소, 인원, 팀 수 조건과 개인전 예외", () => {
  const game = { places: ["hall"], mode: "both", profile: {
    people: { min: 10, max: 40 }, recommendedTeams: { min: 2, max: 4 },
  }};
  assert.ok(fitsCurrentConditions(game, input));
  assert.ok(!fitsCurrentConditions(game, { ...input, people: 41 }));
  assert.ok(!fitsCurrentConditions(game, { ...input, place: "bus" }));
  assert.ok(!fitsCurrentConditions(game, { ...input, teams: Array(5) }));
  assert.ok(fitsCurrentConditions(game, { ...input, teams: Array(5), mode: "personal" }));
});

test("기기 저장 후 교체하고 다시 열 때 다른 순서의 ID 유지", () => {
  const values = new Map();
  globalThis.window = { crypto, localStorage: {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
  }};
  try {
    const saved = saveCueSheet({ ...input, name: "새터", games: plan });
    updateCueSheet({ ...saved, games: replaceGame(saved.games, index, alternative) });
    const loaded = loadCueSheets();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].games[index].id, alternative.id);
    saved.games.forEach((g, i) => assert.equal(loaded[0].games[i].planItemId === g.planItemId, i !== index));
  } finally { delete globalThis.window; }
});

test("MC 전용과 알 수 없는 종류는 숨기고 퀴즈는 문제만 출력", () => {
  for (const kind of ["host-only", "unknown", undefined]) {
    assert.equal(publicPrompt({ kind, prompt: "비밀" }), "");
  }
  assert.equal(publicPrompt({ kind: "quiz", prompt: "문제", answer: "정답" }), "문제");
  assert.equal(publicPrompt({ kind: "prompt", prompt: "질문" }), "질문");
  assert.equal(publicPrompt(), "");
});

test("동점 공동 순위와 원본 순서 보존", () => {
  const rows = [5, 20, 20, 0].map((score, i) => ({ score, name: String(i) }));
  assert.deepEqual(standings(rows).map(r => r.rank), [1, 1, 3, 4]);
  assert.equal(rows[0].score, 5);
});
