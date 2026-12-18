import test from "node:test";
import assert from "node:assert/strict";
import { drawQuestions, selectedQuestions } from "../src/lib/games/question-selection.ts";

const items = Array.from({length:40}, (_,i) => ({id:String(i),prompt:"문항 " + i}));
const ids = items.map(i => i.id);

test("40개 중 15개 추첨 후 저장한 선택만 복원한다", () => {
  const drawn = drawQuestions([...ids, ids[0]], 15);
  assert.equal(new Set(drawn).size, 15);
  const saved = JSON.parse(JSON.stringify(drawn));
  const restored = selectedQuestions([...items,{id:"new"}],saved);
  assert.deepEqual(new Set(restored.map(i => i.id)), new Set(drawn));
});

test("잘못된 개수로는 추첨하지 않는다", () => {
  for(const n of [0,-1,41,1.2,NaN]) assert.deepEqual(drawQuestions(ids,n),[]);
});

test("직접 고른 항목이 사라져도 다른 문항으로 채우지 않는다", () => {
  assert.deepEqual(selectedQuestions(items,["2","4","deleted"]), [items[2],items[4]]);
  assert.deepEqual(selectedQuestions(items,["deleted"]),[]);
  assert.deepEqual(selectedQuestions(items),items);
});
