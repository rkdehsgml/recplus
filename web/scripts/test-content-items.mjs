import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraft, exportContent, reviewImport, validateDraft } from "../src/lib/games/content-items.ts";

const quiz = { ...emptyDraft, kind: "quiz", prompt: "[음식] ㄸㅂㅇ", answer: "떡볶이", hint: '매콤한, "분식"\n두 번째 줄' };
const review = (input, existing = [], filename = "") => reviewImport(input, "g", "prompt", existing, true, filename);

test("CSV와 JSON은 한글, 따옴표, 쉼표, 줄바꿈, 분류를 보존한다", () => {
  const row = { ...quiz, category: "음식", difficulty: "easy" };
  for (const format of ["csv", "json"]) {
    const exported = exportContent("g", [row], format, true);
    assert.deepEqual(review(exported, [], "file." + format)[0].draft, row);
  }
});
test("다른 게임, 잘못된 유형, 정답 누락, 길이 초과를 거부한다", () => {
  for (const invalid of [{game_id: "other"}, {kind: "toString"}, {answer: " "}, {prompt:"X".repeat(3001)}, {difficulty:"bad"}]) {
    assert.throws(() => validateDraft({ ...quiz, ...invalid }, "g", true));
  }
  assert.throws(() => validateDraft({ ...quiz, category:"음식" }, "g", false));
  assert.equal(validateDraft({ ...quiz, answer:0 }, "g", false).answer, "0");
});
test("기존 문항과 파일 안의 중복을 구분하고 초성이 같은 다른 정답은 허용한다", () => {
  const rows = review(JSON.stringify([{ ...quiz, prompt:"[음식]ㄸ ㅂ ㅇ" }, { ...quiz, answer:"다른 정답" }, { ...quiz, answer:"다른정답" }]), [quiz]);
  assert.deepEqual(rows.map(row => row.error), ["중복 문항", "", "중복 문항"]);
});
test("엑셀 붙여넣기, 한 줄 제시어와 파일 형식 오류", () => {
  assert.equal(review("서울\t대한민국\t수도")[0].draft.hint, "수도");
  assert.equal(review("첫째, 둘째\n셋째").length, 2);
  assert.ok(review("\t대한민국\t수도")[0].error);
  assert.throws(() => review("kind,answer\nquiz,1", [], "file.csv"));
  assert.throws(() => review("malformed", [], "file.json"));
  assert.throws(() => review("prompt,answer\n\"열린 따옴표,123"));
});
test("CSV 내보내기에서 수식 실행을 방지한다", () => {
  assert.match(exportContent("g", [{ ...quiz, prompt:"=2+3" }], "csv", false), /'=2\+3/);
});
test("한 번에 최대 500개와 용량 한도를 확인한다", () => {
  assert.equal(review(Array.from({length:500}, (_,i) => String(i)).join("\n")).length, 500);
  assert.throws(() => review("가\n".repeat(501)));
  assert.throws(() => review("가".repeat(300000)));
});
