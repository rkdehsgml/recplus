import type { Metadata } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import PwaRuntime from "./pwa-runtime";
import EventBasket from "./event-basket";
import { EventDraftProvider } from "./event-draft";
import SiteFooter from "./site-footer";
import SiteHeader from "./site-header";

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
  icons: { apple: "/icons/recplus-icon.svg" },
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
