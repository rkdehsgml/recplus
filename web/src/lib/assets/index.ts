/**
 * [에셋 모듈 통합 진입점]
 * `@/lib/assets` 경로 하나로 아이콘, 게임 커버, 사운드, 미디어 스토리지 설정을 모두 불러올 수 있습니다.
 */

export {
  ARCHETYPE_COVER_PATHS,
  BRAND_ICON_PATHS,
  MEDIA_STORAGE_CONFIG,
  SOUND_EFFECT_PATHS,
} from "./asset-paths";

export { gameCovers, getGameCoverSrc } from "./game-covers";
