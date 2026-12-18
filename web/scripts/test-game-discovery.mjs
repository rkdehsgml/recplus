import test from "node:test";
import assert from "node:assert/strict";
import { generatedFallbackGames as games } from "../src/data/generated-game-catalog.ts";
import { guideFor } from "../src/data/game-guides.ts";
import { addedTime, airYear, airYears, trendFor } from "../src/lib/games/game-history.ts";
import { recommendGames, fitsCurrentConditions } from "../src/engine/recommend.ts";

test("공식 게임에만 추천 상황과 진행 팁을 제공한다", () => {
  for (const game of games) {
    assert.ok(guideFor(game)?.tip.length > 15, game.id);
    assert.ok(guideFor(game)?.fit.length > 10, game.id);
    assert.equal(guideFor({ ...game, contributed: true }), undefined);
  }
});

test("등록일은 최근순 정렬에만 사용하며 누락된 날짜는 뒤로 보낸다", () => {
  assert.ok(addedTime({createdAt:"2026-08-31T16:00:00Z"})>addedTime({createdAt:"2026-08-30T16:00:00Z"}));
  assert.equal(addedTime({createdAt:"invalid"}),0);
});

test("방송 연도는 확인된 시즌만 표시하고 유행 기록과 분리한다", () => {
  const quiz = games.find(game => game.id === "person-quiz");
  assert.deepEqual(airYears(quiz), [2017,2023]);
  assert.equal(trendFor(quiz), undefined);
  assert.equal(airYear({series:"earth-arcade",season:3,verificationStatus:"needs-verification"}), undefined);
  assert.equal(airYear({series:"earth-arcade",season:5,verificationStatus:"verified"}), undefined);
  assert.equal(trendFor({id:"balance",source:"custom"}), undefined);
  assert.ok(trendFor(games.find(game => game.id === "balance"))?.period);
});

test("직접 선택한 게임은 조건에 맞으면 한 번만 추천하고 맞지 않으면 제외한다", () => {
  for (const game of games) {
    const input = { place:game.places[0], people:game.profile.people.min, mode:game.mode, targetMinutes:30 };
    const plan = recommendGames(games,input,game.id);
    assert.equal(plan.filter(entry => entry.id === game.id).length, 1, game.id);
    assert.ok(plan.every(entry => fitsCurrentConditions(entry,input)));
    const incompatible = { ...input, people:0 };
    assert.ok(!recommendGames(games,incompatible,game.id).some(entry => entry.id === game.id));
  }
});
