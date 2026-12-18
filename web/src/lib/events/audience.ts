/**
 * [프로젝터/외부 모니터용 관객 화면 데이터 필터]
 * - 진행자만 봐야 하는 제시어(`host-only`)나 퀴즈 정답은 숨기고 참가자에게 공개 가능한 문구만 추출합니다.
 * - 점수판 공개 시 동점자에게 공동 순위(예: 1위, 1위, 3위)를 부여해 정렬합니다.
 */
import type { GameItem } from "../games/game-types";

export function publicPrompt(item?: GameItem) {
  return item?.kind === "quiz" || item?.kind === "prompt" ? item.prompt : "";
}

export function standings(rows: { name: string; score: number }[]) {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map(({ name, score }, i) => {
    if (!i || sorted[i - 1].score !== score) rank = i + 1;
    return { name, score, rank };
  });
}
