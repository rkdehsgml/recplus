/**
 * [PWA 웹 앱 매니페스트]
 * - 모바일 홈 화면에 '앱처럼 추가'했을 때 표시될 이름, 배경색, 아이콘(`BRAND_ICON_PATHS`)을 정의합니다.
 */
import type { MetadataRoute } from "next";
import { BRAND_ICON_PATHS } from "@/lib/assets";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "레크플러스 - 현장 레크리에이션 진행 도구",
    short_name: "레크플러스",
    description: "큐시트와 현장 진행 도구를 한 곳에서 준비하는 레크리에이션 진행자용 앱",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0f",
    theme_color: "#0a0a0f",
    lang: "ko-KR",
    categories: ["productivity", "entertainment"],
    icons: [
      { src: BRAND_ICON_PATHS.default, sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: BRAND_ICON_PATHS.maskable, sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
