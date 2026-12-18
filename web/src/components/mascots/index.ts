/**
 * [마스코트 에셋 통합 진입점]
 * `@/components/mascots`에서 메인 앵무새('큐')와 크루 캐릭터를 한 번에 불러올 수 있습니다.
 */
export { default as ParrotMascot, type ParrotPose } from "./parrot-mascot";
export { default as CrewMascot, type CrewCharacter, type CrewPose } from "./crew-mascot";
