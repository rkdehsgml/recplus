/**
 * [게임 커버 이미지 매핑 & 조회 헬퍼]
 *
 * 이 파일의 역할:
 * - 특정 게임 전용 커버 이미지가 있으면 우선 사용하고,
 *   없으면 게임 유형(`QUIZ`, `TALK` 등)에 맞는 기본 일러스트를 반환합니다.
 *
 * 새 게임 전용 커버 이미지를 추가하는 방법:
 * 1. 이미지 파일(권장: 가로형 `.webp`)을 `web/public/games/covers/` 폴더에 넣습니다.
 *    예: `web/public/games/covers/choseong.webp`
 * 2. 아래 `gameCovers` 객체에 `"게임ID": "/games/covers/파일명.webp"` 한 줄만 추가합니다.
 *    → 홈 추천 덱, 게임 라이브러리, 큐시트, 행사 준비 화면에 모두 자동 반영됩니다!
 */

import type { Archetype } from "../games/game-types";
import { ARCHETYPE_COVER_PATHS } from "./asset-paths";

/** 개별 게임 ID -> `public/games/...` 정적 이미지 경로 매핑 표 */
export const gameCovers: Readonly<Partial<Record<string, `/games/${string}`>>> = {
  // 예시:
  // choseong: "/games/covers/choseong.webp",
  // balance: "/games/covers/balance.webp",
};

/**
 * 게임 객체를 받아 화면 `<Image src={...} />`에 바로 넣을 수 있는 커버 경로를 돌려줍니다.
 * - 개별 커버(`gameCovers[game.id]`)가 등록되어 있으면 해당 이미지를 사용합니다.
 * - 등록되어 있지 않으면 유형별 기본 커버(`ARCHETYPE_COVER_PATHS[game.archetype]`)로 폴백합니다.
 */
export function getGameCoverSrc(game: { id: string; archetype: Archetype }): string {
  return gameCovers[game.id] ?? ARCHETYPE_COVER_PATHS[game.archetype];
}
