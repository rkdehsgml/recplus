/**
 * [앱 최상위 루트 레이아웃]
 * - 모든 페이지에 공통으로 적용되는 폰트(Pretendard), 전역 CSS, 상단 헤더, 하단 푸터,
 *   오프라인 서비스 워커(`PwaRuntime`), 임시 행사 바구니(`EventDraftProvider` + `EventBasket`)를 감쌉니다.
 */
import type { Metadata } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { BRAND_ICON_PATHS } from "@/lib/assets";
import PwaRuntime from "@/components/layout/pwa-runtime";
import EventBasket from "@/components/layout/event-basket";
import { EventDraftProvider } from "@/components/layout/event-draft";
import SiteFooter from "@/components/layout/site-footer";
import SiteHeader from "@/components/layout/site-header";

const title = "레크플러스 | 모임에 딱 맞는 레크리에이션";
const description = "MT·새터·워크숍 진행자를 위한 레크리에이션 큐시트와 현장 진행 도구";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "레크플러스",
    title,
    description,
  },
  appleWebApp: { capable: true, title: "레크플러스", statusBarStyle: "black-translucent" },
  icons: { apple: BRAND_ICON_PATHS.default },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <a className="skipLink" href="#main-content">본문 바로가기</a>
        <SiteHeader />
        <PwaRuntime />
        <EventDraftProvider>
          <div id="main-content" tabIndex={-1}>{children}</div>
          <EventBasket />
        </EventDraftProvider>
        <SiteFooter
          operatorName={process.env.NEXT_PUBLIC_OPERATOR_NAME}
          supportEmail={process.env.NEXT_PUBLIC_SUPPORT_EMAIL}
          businessRegNo={process.env.NEXT_PUBLIC_BUSINESS_REG_NO}
          ecommerceRegNo={process.env.NEXT_PUBLIC_ECOMMERCE_REG_NO}
          businessAddress={process.env.NEXT_PUBLIC_BUSINESS_ADDRESS}
        />
      </body>
    </html>
  );
}
