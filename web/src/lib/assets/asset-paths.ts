/**
 * [중앙 에셋 경로 & 미디어 스토리지 설정]
 *
 * 이 파일의 역할:
 * - 앱 전체에서 사용하는 정적 에셋(아이콘, 유형별 기본 커버, 효과음, 이미지) 경로와
 *   Supabase 미디어 스토리지 설정을 한곳에서 관리합니다.
 *
 * 언제 이 파일을 수정하나요?
 * - 앱 로고/PWA 아이콘 파일명을 바꿀 때 (`BRAND_ICON_PATHS`)
 * - 현장 진행용 타이머 알림음·사운드보드 효과음을 추가할 때 (`SOUND_EFFECT_PATHS`)
 * - 관리자 미디어 업로드 용량 제한이나 허용 확장자를 조정할 때 (`MEDIA_STORAGE_CONFIG`)
 */

import type { Archetype } from "../games/game-types";

/** PWA 매니페스트, 브라우저 탭, iOS 홈 화면에 공통으로 쓰는 브랜드 아이콘 경로 */
export const BRAND_ICON_PATHS = {
  default: "/icons/recplus-icon.svg",
  maskable: "/icons/recplus-maskable.svg",
} as const;

/**
 * 게임 6대 유형(Archetype)별 기본 커버 일러스트 경로
 * - 실제 파일 위치: `web/public/games/types/*.webp`
 * - 개별 게임 전용 커버가 없을 때 이 기본 이미지가 자동으로 표시됩니다.
 */
export const ARCHETYPE_COVER_PATHS: Readonly<Record<Archetype, `/games/types/${string}.webp`>> = {
  QUIZ: "/games/types/quiz.webp",
  TALK: "/games/types/talk.webp",
  SURVIVAL: "/games/types/survival.webp",
  PERFORM: "/games/types/perform.webp",
  PICK: "/games/types/pick.webp",
  BOMB: "/games/types/bomb.webp",
};

/**
 * 현장 진행용 내장 효과음(사운드보드 · 타이머 알림) 경로 레지스트리
 * - 실제 파일 위치: `web/public/sounds/effects/`
 * - 추후 오프라인 효과음 파일을 추가할 때 여기에 키와 경로만 등록해 불러오면 됩니다.
 *
 * 예시:
 *   timerEnd: "/sounds/effects/timer-end.mp3",
 *   correct: "/sounds/effects/correct.mp3",
 */
export const SOUND_EFFECT_PATHS: Readonly<Record<string, `/sounds/${string}`>> = {};

/**
 * Supabase Storage 기반 게임 문항 미디어(이미지·오디오 클립) 공통 규격
 * - 관리자 업로드(`admin/media/upload.ts`)와 현장 재생(`components/media/item-media.tsx`)이
 *   동일한 버킷 이름과 파일 제한을 공유하도록 상수로 묶어 두었습니다.
 */
export const MEDIA_STORAGE_CONFIG = {
  /** Supabase Storage 버킷 이름 */
  bucketName: "game-media",
  /** 업로드 가능한 단일 파일 최대 크기 (25MB) */
  maxFileSizeBytes: 25 * 1024 * 1024,
  /** 이미지 업로드 시 리사이즈할 긴 변의 최대 픽셀 크기 */
  maxImageDimensionPx: 1920,
  /** WebP 변환 품질 (0 ~ 1) */
  webpQuality: 0.88,
  /** 업로드 허용 MIME 타입 목록 */
  supportedMimeTypes: [
    "audio/mpeg",
    "audio/wav",
    "audio/mp4",
    "audio/ogg",
    "image/jpeg",
    "image/webp",
    "image/png",
  ] as const,
} as const;
