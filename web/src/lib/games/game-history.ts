import type { GameAppearance, GameDefinition } from "./game-types";

type Trend = { period: string; note: string };

// A dated popularity report is separate from a TV appearance or catalog timestamp.
const trends = new Map<string, Trend>([
  ["game369", { period: "2000년대 초", note: "2001년 신문에 젊은 층이 즐기던 숫자 놀이로 소개됐어요." }],
  ["sonbyeongho", { period: "2010년 무렵", note: "2010년 해피투게더에서 소개된 뒤 손가락을 접는 놀이가 손병호의 이름으로 모임에 퍼졌어요." }],
  ["balance", { period: "2020년대 초", note: "서로 고르기 어려운 두 선택지를 놓고 취향을 나누는 놀이가 젊은 층에서 인기를 끌었어요." }],
  ["silent-shout", { period: "2000년대", note: "가족오락관의 인기 코너로 알려졌어요. 이후에도 여러 예능에서 다른 방식으로 등장했어요." }],
  ["speed-quiz", { period: "2000년대", note: "제한 시간에 설명을 듣고 단어를 맞히는 형식은 당시 가족오락관의 대표 인기 게임이었어요." }],
]);

export function trendFor(game: GameDefinition) {
  return game.source === "official" && !game.contributed ? trends.get(game.id) : undefined;
}

// Season schedules on tvN. Only associate years with verified catalog records.
const seasons = new Map([
  ["earth-arcade:1", 2022], ["earth-arcade:2", 2023], ["earth-arcade:3", 2025],
  ["new-journey:3", 2017], ["new-journey:8", 2020],
]);

export function airYear(appearance: GameAppearance) {
  return appearance.verificationStatus === "verified"
    ? seasons.get(`${appearance.series}:${appearance.season}`) : undefined;
}

export function airYears(game: GameDefinition) {
  return [...new Set(game.appearances?.map(airYear).filter((year): year is number => !!year))].sort();
}

export function addedTime(game: Pick<GameDefinition, "createdAt">) {
  return Date.parse(game.createdAt ?? "") || 0;
}
