"use client";

/**
 * [하단 공통 푸터]
 * - 서비스 소개, 이용약관/개인정보처리방침 링크, 사업자 정보(환경변수 연동)를 표시합니다.
 * - 현장 진행 화면(`/play/*`)과 관리자 화면(`/admin*`)에서는 몰입을 위해 자동으로 숨겨집니다.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandLogo from "@/components/ui/brand-logo";
import styles from "./site-footer.module.css";

type SiteFooterProps = {
  operatorName?: string;
  supportEmail?: string;
  businessRegNo?: string;
  ecommerceRegNo?: string;
  businessAddress?: string;
};

export default function SiteFooter({
  operatorName,
  supportEmail,
  businessRegNo,
  ecommerceRegNo,
  businessAddress,
}: SiteFooterProps) {
  const pathname = usePathname();

  // 현장 진행 콘솔과 관리자 대시보드에서는 작업 집중을 위해 공용 푸터를 숨깁니다.
  if (pathname.startsWith("/play/") || pathname.startsWith("/admin")) return null;

  const year = new Date().getFullYear();
  const hasBusiness = Boolean(businessRegNo || ecommerceRegNo || businessAddress);

  return (
    <footer className={styles.footer} aria-label="사이트 정보 및 법적 고지">
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.brandCol}>
            <Link className={styles.brandLink} href="/" aria-label="레크플러스 홈">
              <BrandLogo size="sm" />
            </Link>
            <p className={styles.tagline}>
              MT·새터·워크숍 진행자를 위한 레크리에이션 큐시트와 현장 진행 도구.
            </p>
          </div>

          <nav className={styles.columns} aria-label="하단 바로가기">
            <div className={styles.column}>
              <h2>서비스</h2>
              <ul>
                <li><Link href="/games">게임 찾기</Link></li>
                <li><Link href="/create">행사 준비하기</Link></li>
                <li><Link href="/cuesheets">내 행사</Link></li>
                <li><Link href="/games/new">내 게임 만들기</Link></li>
              </ul>
            </div>

            <div className={styles.column}>
              <h2>계정 및 지원</h2>
              <ul>
                <li><Link href="/login">로그인 · 회원가입</Link></li>
                <li><Link href="/account">계정 설정</Link></li>
                {supportEmail && (
                  <li><a href={`mailto:${supportEmail}`}>이메일 문의</a></li>
                )}
              </ul>
            </div>

            <div className={styles.column}>
              <h2>정책 및 고지</h2>
              <ul>
                <li><Link href="/privacy">개인정보 처리방침</Link></li>
                <li><Link href="/terms">서비스 이용약관</Link></li>
                <li><Link href="/legal">법적 고지 및 저작권</Link></li>
              </ul>
            </div>
          </nav>
        </div>

        <div className={styles.bottom}>
          <div className={styles.legalRow}>
            <span className={styles.copyright}>Copyright © {year} RecPlus. All rights reserved.</span>
            <ul className={styles.legalLinks}>
              <li><Link href="/privacy"><strong>개인정보 처리방침</strong></Link></li>
              <li><Link href="/terms">이용약관</Link></li>
              <li><Link href="/legal">법적 고지</Link></li>
            </ul>
            <span className={styles.region}>대한민국</span>
          </div>

          <div className={styles.disclosure}>
            <p>
              운영: {operatorName || "레크플러스(개인 운영)"}
              {supportEmail && (
                <>
                  {" · "}문의: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
                </>
              )}
              {businessAddress && <>{" · "}주소: {businessAddress}</>}
              {businessRegNo && <>{" · "}사업자등록번호: {businessRegNo}</>}
              {ecommerceRegNo && <>{" · "}통신판매업신고번호: {ecommerceRegNo}</>}
              {" · "}호스팅 서비스 제공: Vercel Inc.
              {!hasBusiness && " · 본 서비스는 무료로 제공되며 별도의 유료 결제·통신판매를 진행하지 않습니다."}
            </p>
            <p>
              서비스 내 언급된 방송 프로그램명 및 명칭의 권리는 각 권리자에게 있으며, 레크플러스는 특정 방송사와 무관한 독립 서비스입니다.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
