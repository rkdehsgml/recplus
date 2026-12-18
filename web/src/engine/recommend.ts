/**
 * [큐시트 자동 추천 엔진]
 *
 * 이 파일의 역할:
 * - 행사 조건(장소, 인원, 팀/개인전 모드, 목표 시간)에 맞는 게임을 선별하고,
 *   `오프닝 → 아이스브레이킹 → 메인 → 피날레` 흐름과 목표 시간에 맞춰 자동 배정합니다.
 *
 * 언제 이 파일을 수정하나요?
 * - 단계별 시간 배분 비율을 조정하고 싶을 때 (`phaseRatios`)
 * - 게임 카드에 붙는 한 줄 추천 이유 문구를 바꾸고 싶을 때 (`reasonFor`)
 * - 새로운 추천 필터 조건(예: 준비물 유무, 난이도)을 추가하고 싶을 때 (`fitsCurrentConditions`)
 */
import type { GameDefinition, Phase, Place, PlayMode } from "@/lib/games/game-types";

export type RecommendationInput = {
  place: Place;
  people: number;
  /** `both`(혼합)는 한 행사 큐시트 안에 팀전과 개인전 게임을 함께 배치할 수 있음을 뜻합니다. */
  mode: PlayMode;
  targetMinutes: number;
  teams?: EventTeam[];
};

export type EventTeam = {
  id: string;
  name: string;
};

export type RecommendedGame = GameDefinition & {
  selectedItemIds?: string[];
  allocatedDuration: number;
  reason: string;
  /** 큐시트의 해당 순서에서 실제로 운영·채점할 진행 방식 */
  playMode: "team" | "personal";
};

/** 행사의 표준 4단계 진행 순서 */
const phaseOrder: Phase[] = ["opening", "icebreak", "main", "finale"];

/** 전체 목표 시간 대비 각 단계에 우선 배분할 목표 시간 비율 (합계 1.0 = 100%) */
const phaseRatios: Record<Phase, number> = {
  opening: 0.1,
  icebreak: 0.15,
  main: 0.55,
  finale: 0.2,
};

function supportsMode(game: GameDefinition, mode: RecommendationInput["mode"]) {
  return mode === "both" || game.mode === "both" || game.mode === mode;
}

function supportsPeople(game: GameDefinition, people: number) {
  const range = game.profile?.people;
  return !range || (people >= range.min && (range.max === undefined || people <= range.max));
}

function supportsTeamCount(game: GameDefinition, teams: EventTeam[] | undefined) {
  const range = game.profile?.recommendedTeams;
  return !teams?.length || !range || (teams.length >= range.min && teams.length <= range.max);
}

/** 게임이 팀/개인 둘 다 지원(`both`)할 때 행사 설정에 맞춰 실제 운영 방식을 결정합니다. */
export function playModeFor(game: Pick<GameDefinition, "mode">, eventMode: RecommendationInput["mode"]): "team" | "personal" {
  if (game.mode === "team" || game.mode === "personal") return game.mode;
  return eventMode === "personal" ? "personal" : "team";
}

/** 각 게임이 큐시트에 포함된 이유를 진행자에게 한 줄로 설명합니다. */
function reasonFor(game: GameDefinition, input: RecommendationInput) {
  if (game.source === "custom") return "직접 만든 게임이라 이번 큐시트에 우선 담았어요.";
  if (game.phase === "opening") return `${input.people}명이 부담 없이 시작하기 좋은 게임이에요.`;
  if (game.phase === "icebreak") return "대화를 열고 다음 게임으로 자연스럽게 이어줘요.";
  if (game.phase === "main") {
    return playModeFor(game, input.mode) === "team"
      ? "팀 간 호흡과 경쟁을 끌어올리는 메인 게임이에요."
      : "개인전의 집중도와 속도를 높이는 메인 게임이에요.";
  }
  return "높아진 분위기를 기분 좋게 마무리해줘요.";
}

/** 장소 · 진행 방식 · 인원 범위 · 권장 팀 수를 모두 충족하는지 검사합니다. */
export function fitsCurrentConditions(game: GameDefinition, input: RecommendationInput) {
  return game.places.includes(input.place)
    && supportsMode(game, input.mode)
    && supportsPeople(game, input.people)
    && (playModeFor(game, input.mode) === "personal" || supportsTeamCount(game, input.teams));
}

/**
 * 큐시트의 특정 슬롯(`index`)만 다른 후보 게임으로 교체합니다.
 * - 이미 큐시트에 들어 있는 중복 게임이거나 슬롯의 팀/개인전 방식과 호환되지 않으면 기존 큐시트를 그대로 유지합니다.
 * - 교체 시 기존 슬롯에 배정되어 있던 시간(`allocatedDuration`)과 순서를 그대로 물려받습니다.
 */
export function replaceGame(cue: RecommendedGame[], index: number, game: GameDefinition): RecommendedGame[] {
  const slot = cue[index];
  const isDuplicate = cue.some((entry) => entry.id === game.id);
  const isIncompatibleMode = game.mode !== "both" && game.mode !== slot?.playMode;

  if (!slot || isDuplicate || isIncompatibleMode) return cue;

  return cue.map((entry, currentIndex) => {
    if (currentIndex !== index) return entry;
    return {
      ...game,
      playMode: slot.playMode,
      allocatedDuration: slot.allocatedDuration,
      reason: `기존 순서와 ${slot.allocatedDuration}분 배정을 유지했어요. 권장 시간은 ${game.duration}분이에요.`,
    };
  });
}

/**
 * 전체 게임 풀에서 조건에 맞는 큐시트를 자동 구성합니다.
 * 1단계: 현재 장소·인원·모드에 맞는 후보만 필터링
 * 2단계: 오프닝 → 아이스브레이킹 → 메인 → 피날레 비율대로 우선 채움 (직접 고른 게임/내 게임 우선)
 * 3단계: 시간이 남으면 아직 선택되지 않은 고에너지 게임을 추가하고, 5분 단위로 총 시간을 목표 시간에 맞춤
 */
export function recommendGames(
  allGames: GameDefinition[],
  input: RecommendationInput,
  preferredId?: string,
): RecommendedGame[] {
  // 1단계: 조건 필터링
  const available = allGames.filter((game) => fitsCurrentConditions(game, input));
  const selected: GameDefinition[] = [];

  // 2단계: 단계별 목표 비율에 맞춰 게임 배정
  for (const phase of phaseOrder) {
    const target = input.targetMinutes * phaseRatios[phase];
    const candidates = available
      .filter((game) => game.phase === phase)
      .sort(
        (a, b) =>
          Number(b.id === preferredId) - Number(a.id === preferredId)
          || Number(b.source === "custom") - Number(a.source === "custom")
          || a.energy - b.energy,
      );

    let phaseMinutes = 0;
    for (const game of candidates) {
      if (phaseMinutes >= target && selected.length > 0) break;
      selected.push(game);
      phaseMinutes += game.duration;
    }
  }

  // 목표 시간보다 부족하면 남은 후보 중 에너지가 높은 게임을 추가 보충
  const selectedIds = new Set(selected.map((game) => game.id));
  const extras = available
    .filter((game) => !selectedIds.has(game.id))
    .sort((a, b) => b.energy - a.energy || a.duration - b.duration);

  let currentMinutes = selected.reduce((sum, game) => sum + game.duration, 0);
  for (const game of extras) {
    if (currentMinutes >= input.targetMinutes - 5) break;
    selected.push(game);
    currentMinutes += game.duration;
  }

  // 단계 순서 및 에너지 오름차순으로 정렬 후 추천 메타데이터 부착
  const result = selected
    .sort((a, b) => phaseOrder.indexOf(a.phase) - phaseOrder.indexOf(b.phase) || a.energy - b.energy)
    .map((game) => ({
      ...game,
      allocatedDuration: game.duration,
      reason: game.id === preferredId ? "라이브러리에서 직접 고른 게임이에요." : reasonFor(game, input),
      playMode: playModeFor(game, input.mode),
    }));

  // 3단계: 총 배정 시간이 목표 시간을 초과하면 뒤쪽 게임부터 5분씩 줄임 (최소 5분 보장)
  let total = result.reduce((sum, game) => sum + game.allocatedDuration, 0);
  while (total > input.targetMinutes) {
    const reducible = [...result].reverse().find((game) => game.allocatedDuration > 5);
    if (!reducible) break;
    reducible.allocatedDuration -= 5;
    total -= 5;
  }

  // 반대로 총 배정 시간이 목표 시간보다 모자라면 메인 게임부터 우선 5분씩 늘림
  const expandable = result
    .filter((game) => game.phase === "main")
    .concat(result.filter((game) => game.phase !== "main"));

  let cursor = 0;
  while (total < input.targetMinutes && expandable.length) {
    expandable[cursor % expandable.length].allocatedDuration += 5;
    total += 5;
    cursor += 1;
  }

  return result;
}
