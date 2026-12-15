import Papa from "papaparse";
import type { GameItemKind } from "./game-types";

export const kinds = { quiz: "퀴즈", prompt: "제시어", "host-only": "진행자 전용" } as const;
export const levels = { easy: "쉬움", moderate: "보통", advanced: "어려움" } as const;
export type Draft = {
  kind: GameItemKind;
  prompt: string;
  answer: string;
  hint: string;
  category: string;
  difficulty: keyof typeof levels | "";
};
export type Item = Draft & { id: string; position: number };
export const emptyDraft: Draft = { kind: "prompt", prompt: "", answer: "", hint: "", category: "", difficulty: "" };
export const maxBatch = 500;
export const maxBytes = 800_000;

export function normalized(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
}

// 초성이 같아도 정답이 다른 퀴즈는 별도 문항이다.
export function itemKey(item: Draft) {
  return JSON.stringify([item.kind, normalized(item.prompt), normalized(item.answer)]);
}

function field(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "string" && typeof value !== "number") throw Error("문자 또는 숫자만 입력하세요.");
  return String(value).trim();
}

export function validateDraft(row: unknown, gameId: string, hasMetadata: boolean): Draft {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw Error("문항 형식을 확인하세요.");
  const data = row as Record<string, unknown>;
  if (field(data.game_id) && field(data.game_id) !== gameId) throw Error("다른 게임의 문항입니다.");
  const kind = field(data.kind) as GameItemKind;
  const prompt = field(data.prompt);
  const answer = field(data.answer);
  const hint = field(data.hint);
  const category = field(data.category);
  const difficulty = field(data.difficulty) as Draft["difficulty"];
  if (!Object.hasOwn(kinds, kind)) throw Error("유형은 quiz, prompt, host-only 중 하나여야 합니다.");
  if (!prompt) throw Error("문제 또는 제시어를 입력하세요.");
  if (kind === "quiz" && !answer) throw Error("퀴즈에는 정답이 필요합니다.");
  if ([prompt, answer, hint].some(value => value.length > 3000)) throw Error("항목별로 3,000자까지 입력할 수 있습니다.");
  if (category.length > 60) throw Error("주제는 60자까지 입력할 수 있습니다.");
  if (difficulty && !Object.hasOwn(levels, difficulty)) throw Error("난이도는 easy, moderate, advanced 중 하나여야 합니다.");
  if (!hasMetadata && (category || difficulty)) throw Error("주제와 난이도를 저장하려면 DB 업데이트가 필요합니다.");
  return { kind, prompt, answer, hint, category, difficulty };
}

const columns = ["game_id", "kind", "prompt", "answer", "hint", "category", "difficulty"];

function readRows(input: string, defaultKind: GameItemKind, filename: string): unknown[] {
  const raw = input.replace(/^\uFEFF/, "").replace(/^[\r\n]+|[\r\n]+$/g, "");
  if (!raw) throw Error("가져올 문항을 입력하세요.");
  if (/\.json$/i.test(filename) || /^\s*(\{|\[\s*[{"\]])/.test(raw)) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw Error("JSON 문법을 확인하세요."); }
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  const firstLine = raw.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes("\t") ? "\t" : ",";
  const names = firstLine.split(delimiter).map(name => name.trim().replaceAll('"', ""));
  const hasHeader = names.includes("prompt") && names.every(name => columns.includes(name));
  if (!hasHeader && (/\.csv$/i.test(filename) || names.includes("game_id") || names.includes("kind"))) {
    throw Error("CSV 열 이름을 확인하세요. prompt 열이 필요합니다.");
  }
  if (!hasHeader && delimiter !== "\t") {
    return raw.split(/\r?\n/).filter(line => line.trim()).map(prompt => ({ kind: defaultKind, prompt }));
  }
  const { data, errors } = Papa.parse<string[]>(raw, { delimiter, skipEmptyLines: "greedy" });
  if (errors.length) throw Error("따옴표와 열 구분을 확인하세요.");
  const header = hasHeader ? data.shift()!.map(value => value.trim()) : ["prompt", "answer", "hint"];
  if (header.some(name => !columns.includes(name)) || new Set(header).size !== header.length) {
    throw Error("알 수 없거나 중복된 열 이름이 있습니다. 예시 CSV를 확인하세요.");
  }
  return data.map(row => {
    if (row.length > header.length) throw Error("열이 너무 많습니다. 쉼표가 든 내용은 큰따옴표로 감싸세요.");
    return { kind: defaultKind, ...Object.fromEntries(row.map((value, i) => [header[i], value])) };
  });
}

export function reviewImport(input: string, gameId: string, defaultKind: GameItemKind, items: Item[], hasMetadata: boolean, filename = "") {
  if (new TextEncoder().encode(input).length > maxBytes) throw Error("한 번에 800KB까지 가져올 수 있습니다.");
  const rows = readRows(input, defaultKind, filename);
  if (!rows.length || rows.length > maxBatch) throw Error(`한 번에 1~${maxBatch}개 문항을 가져올 수 있습니다.`);
  const seen = new Set(items.map(itemKey));
  return rows.map((row, index) => {
    const number = index + 1;
    try {
      const draft = validateDraft(row, gameId, hasMetadata);
      const key = itemKey(draft);
      if (seen.has(key)) return { number, error: "중복 문항", draft };
      seen.add(key);
      return { number, error: "", draft };
    } catch (error) {
      return { number, error: (error as Error).message, draft: null };
    }
  });
}

export function exportContent(gameId: string, items: Draft[], format: "csv" | "json", hasMetadata: boolean) {
  const rows = items.map(({ kind, prompt, answer, hint, category, difficulty }) =>
    ({ game_id: gameId, kind, prompt, answer, hint, ...(hasMetadata ? { category, difficulty } : {}) }));
  return format === "json" ? JSON.stringify(rows, null, 2)
    : "\uFEFF" + Papa.unparse(rows, { escapeFormulae: true, columns: hasMetadata ? columns : columns.slice(0, 5) });
}
