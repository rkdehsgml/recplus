import Link from "next/link";
import styles from "./page.module.css";

export const metadata = { title: "법적 고지 및 저작권 | 레크플러스" };

export default function LegalNoticePage() {
  const operatorName = process.env.NEXT_PUBLIC_OPERATOR_NAME;
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  const businessRegNo = process.env.NEXT_PUBLIC_BUSINESS_REG_NO;
  const ecommerceRegNo = process.env.NEXT_PUBLIC_ECOMMERCE_REG_NO;
  const businessAddress = process.env.NEXT_PUBLIC_BUSINESS_ADDRESS;

  return (
    <main className={styles.page}>
      <p className={styles.eyebrow}>RECPLUS LEGAL</p>
      <h1>법적 고지 및 저작권</h1>
      <p className={styles.updated}>최종 갱신일: 2026년 12월 16일</p>
      <p className={styles.notice}>
        레크플러스는 현재 비영리·무료로 운영되는 개인 웹 서비스입니다. 이용자가 안심하고 서비스를 이용할 수 있도록 저작권, 쿠키·추적 여부, 운영 기준을 투명하게 공개합니다.
      </p>

      <div className={styles.contents}>
        <section>
          <h2>1. 저작권 및 상표권 안내</h2>
          <ul>
            <li>레크플러스의 로고, 심볼, 마스코트 캐릭터, UI 디자인 및 자체 작성한 게임 설명·오리지널 문항 데이터의 저작권은 레크플러스 운영자에게 있습니다.</li>
            <li>서비스 내 컬렉션·방송 기록에 언급된 방송 프로그램명(예: 신서유기, 뿅뿅 지구오락실 등)과 관련 명칭의 상표권 및 권리는 각 권리자에게 있으며, 레크플러스는 해당 방송사·제작사와 제휴하거나 공식 후원받는 서비스가 아닙니다.</li>
            <li>방송 프로그램의 캡처 이미지, 로고, 음원 등 제3자의 저작물은 무단으로 복제·재배포하지 않는 것을 원칙으로 하며, 권리 침해가 우려되는 내용이 있다면 아래 문의처로 알려주시면 신속히 검토 후 조치하겠습니다.</li>
          </ul>
        </section>

        <section>
          <h2>2. 무료 운영 및 결제·환불 안내</h2>
          <p>
            현재 레크플러스의 모든 기능은 무료로 제공되며, 별도의 유료 결제·구독·통신판매를 진행하지 않습니다. 따라서 별도의 결제 수단이나 환불 절차가 발생하지 않습니다. 향후 유료 기능 또는 디지털 콘텐츠 판매를 도입할 경우, 시행 전에 전자상거래법에 따른 사업자 정보와 환불 정책을 별도로 안내하겠습니다.
          </p>
        </section>

        <section>
          <h2>3. 쿠키 및 외부 분석 툴 사용 현황</h2>
          <ul>
            <li><strong>필수 인증 쿠키:</strong> 로그인 상태를 안전하게 유지하기 위한 인증 세션 쿠키(Supabase Auth)만 사용합니다.</li>
            <li><strong>브라우저 기기 저장(localStorage):</strong> 로그인하지 않고도 행사 플랜, 진행 상태, 내 게임을 저장하고 이어서 쓸 수 있도록 이용자 브라우저 내부에만 데이터를 보관합니다.</li>
            <li><strong>광고·행동 추적 툴 미사용:</strong> 현재 Google Analytics, Meta Pixel 등 제3자 광고·행동 추적 스크립트를 설치하지 않았습니다.</li>
          </ul>
        </section>

        <section>
          <h2>4. 운영 정보 및 문의</h2>
          <ul>
            <li>운영: {operatorName || "레크플러스 (개인 운영)"}</li>
            <li>호스팅 서비스 제공: Vercel Inc.</li>
            <li>인증·데이터베이스 인프라: Supabase Inc.</li>
            {businessAddress && <li>사업장 주소: {businessAddress}</li>}
            {businessRegNo && <li>사업자등록번호: {businessRegNo}</li>}
            {ecommerceRegNo && <li>통신판매업신고번호: {ecommerceRegNo}</li>}
            <li>
              권리 침해 신고 및 서비스 문의:{" "}
              {supportEmail ? (
                <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
              ) : (
                "정식 공개 전 운영자 문의 이메일이 등록됩니다."
              )}
            </li>
          </ul>
        </section>
      </div>

      <div className={styles.links}>
        <Link href="/privacy">개인정보 처리방침</Link>
        <Link href="/terms">서비스 이용약관</Link>
        <Link href="/">홈으로 돌아가기</Link>
      </div>
    </main>
  );
}
