/**
 * [게임 에디토리얼(진행 팁 · 유행 시기 · 방송 등장 기록) 조합 및 검증]
 * - DB에 저장된 관리자 편집 가이드가 있으면 우선 사용하고,
 *   없으면 정적 기본 가이드(`game-guides.ts`)와 유행 이력(`game-history.ts`)을 합쳐 반환합니다.
 */
import type { GameDefinition } from "./game-types.ts";
import { gameSeriesLabels } from "./game-types.ts";
import { guideFor } from "../../data/game-guides.ts";
import { airYear, trendFor } from "./game-history.ts";

export type Editorial = {
  fit: string;
  tips: string[];
  collections: string[];
  trends: { period: string; start: string; end: string; note: string }[];
  shows: { program: string; season: string; episode: string; year: string; note: string }[];
};

export function editorialFor(game: GameDefinition): Editorial {
  if (game.editorial) return game.editorial;
  const guide = guideFor(game);
  const trend = trendFor(game);
  return {
    fit: guide?.fit ?? "",
    tips: guide ? [guide.tip] : [],
    collections: [],
    trends: trend ? [{ period: trend.period, start: "", end: "", note: trend.note }] : [],
    shows: (game.appearances ?? []).map((a) => ({
      program: gameSeriesLabels[a.series],
      season: String(a.season),
      episode: String(a.episode ?? ""),
      year: String(airYear(a) ?? ""),
      note: a.variantName,
    })),
  };
}

export function matchesPeriod(data: Editorial, value: string) {
  if (value === "all") return true;
  if (value === "trend") return !!data.trends.length;
  if (value === "aired") return data.shows.some((show) => show.year);
  const decade = Number(value);
  return (
    data.shows.some((s) => s.year && +s.year >= decade && +s.year < decade + 10) ||
    data.trends.some((t) => {
      const year = t.start || t.period.match(/\d{4}/)?.[0] || t.end;
      return !!year && +year < decade + 10 && +(t.end || year) >= decade;
    })
  );
}

export function validateEditorial(input: Editorial): Editorial {
  function field(value: string, limit: number, required = false) {
    if (typeof value !== "string" || value.trim().length > limit || (required && !value.trim()))
      throw Error("입력 내용을 확인해 주세요.");
    return value.trim();
  }
  function number(value: string, year = false) {
    const clean = field(value, 4);
    if (clean && !(year ? /^(19|20)\d{2}$/ : /^[1-9]\d{0,3}$/).test(clean))
      throw Error("연도는 1900~2099, 시즌과 회차는 양의 정수로 입력하세요.");
    return clean;
  }
  for (const list of [input.tips, input.trends, input.shows, input.collections]) {
    if (!Array.isArray(list) || list.length > 40) throw Error("한 항목에 40개까지 등록할 수 있어요.");
  }
  return {
    fit: field(input.fit, 250),
    tips: input.tips.map((t) => field(t, 500, true)),
    collections: [...new Set(input.collections.map((t) => field(t, 40, true)))],
    trends: input.trends.map((t) => {
      const start = number(t.start, true),
        end = number(t.end, true);
      if (start && end && start > end) throw Error("종료 연도를 확인하세요.");
      return { period: field(t.period, 50, true), start, end, note: field(t.note, 500) };
    }),
    shows: input.shows.map((s) => ({
      program: field(s.program, 80, true),
      season: number(s.season),
      episode: number(s.episode),
      year: number(s.year, true),
      note: field(s.note, 500),
    })),
  };
}

export function readEditorial(data: unknown) {
  try {
    return validateEditorial(data as Editorial);
  } catch {
    return undefined;
  }
}
