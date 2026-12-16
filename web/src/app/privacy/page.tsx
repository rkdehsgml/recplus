import Link from "next/link";
import styles from "../legal/page.module.css";

export const metadata = { title: "개인정보 처리방침 | 레크플러스" };

export default function PrivacyPage() {
  const operatorName = process.env.NEXT_PUBLIC_OPERATOR_NAME;
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  return (
    <main className={styles.page}>
      <p className={styles.eyebrow}>RECPLUS POLICY</p>
      <h1>개인정보 처리방침</h1>
      <p className={styles.updated}>시행일: 2026년 12월 16일</p>
      <p className={styles.notice}>레크플러스는 서비스 제공에 꼭 필요한 최소한의 정보만 처리합니다. 회원가입 동의와 커뮤니티 게임 공개 동의는 서로 분리하며, 만 14세 이상을 대상으로 회원가입을 제공합니다.</p>
      <div className={styles.contents}>
        <section>
          <h2>0. 개인정보 처리자</h2>
          <p>{operatorName ? `${operatorName} (레크플러스 운영자)` : "레크플러스 운영자 (정식 공개 전 운영자명과 연락처가 설정됩니다.)"}</p>
        </section>
        <section>
          <h2>1. 처리하는 정보와 최소 수집 원칙</h2>
          <ul>
            <li><strong>계정 정보(회원가입 시):</strong> 이메일 주소, 인증·보안에 필요한 로그인 정보(암호화된 비밀번호 등)와 약관·방침 동의 기록</li>
            <li><strong>서비스 이용 데이터:</strong> 사용자가 직접 작성한 행사 플랜, 게임 스냅샷, 진행 기록, 추가 문제 팩, 내 게임과 검수 요청 기록</li>
            <li><strong>기기 저장 데이터(비로그인 포함):</strong> 로그인 없이도 행사 준비와 현장 진행을 이어갈 수 있도록 이용자 브라우저(localStorage)에 저장되는 큐시트·진행 상태·내 게임</li>
          </ul>
          <p>이름, 전화번호, 주소, 주민등록번호 등 불필요한 개인정보는 수집하지 않습니다. 만 14세 미만 아동은 법정대리인 동의 절차 없이 회원가입할 수 없습니다.</p>
        </section>
        <section>
          <h2>2. 처리 목적, 보유 기간 및 파기</h2>
          <p>수집한 정보는 계정 인증, 여러 기기 간 데이터 동기화, 행사 진행, 사용자 게임 검수, 보안과 장애 대응을 위해서만 사용합니다. 개인정보는 회원 탈퇴 또는 처리 목적 달성 시 지체 없이 복구할 수 없는 전자적 방법으로 영구 삭제합니다. 이용자가 개별 콘텐츠를 삭제하거나 계정 설정에서 계정을 삭제하면 계정에 연결된 서버 데이터와 브라우저 내 서비스 데이터를 함께 삭제합니다.</p>
        </section>
        <section>
          <h2>3. 쿠키 및 기기 저장소 안내</h2>
          <ul>
            <li><strong>필수 인증 쿠키:</strong> 로그인 세션 유지와 보안을 위해 Supabase Auth 필수 쿠키를 사용합니다.</li>
            <li><strong>광고·추적 쿠키 미사용:</strong> 맞춤형 광고나 제3자 방문자 행동 분석(Google Analytics 등)을 위한 쿠키는 사용하지 않습니다.</li>
            <li><strong>거부 방법:</strong> 브라우저 설정에서 쿠키 및 사이트 데이터 저장을 차단하거나 삭제할 수 있습니다. 다만 필수 쿠키를 차단하면 로그인 상태 유지가 제한될 수 있습니다.</li>
          </ul>
        </section>
        <section>
          <h2>4. 개인정보 처리 위탁 및 국외 이전 안내</h2>
          <p>안정적인 웹 호스팅과 계정·데이터베이스 운영을 위해 아래 해외 클라우드 인프라를 이용합니다.</p>
          <ul>
            <li><strong>Supabase Inc. (인증·데이터베이스·스토리지):</strong> 이전 항목은 계정 이메일·인증 정보 및 사용자가 저장한 행사·게임 데이터이며, 서비스 이용 시 암호화된 네트워크(HTTPS/TLS)를 통해 클라우드 서버(미국/해외 리전)로 전송·보관됩니다. 회원 탈퇴 시 즉시 파기됩니다.</li>
            <li><strong>Vercel Inc. (웹 호스팅 및 전송):</strong> 서비스 접속 과정에서 발생하는 IP 주소·요청 로그 등 웹 통신 정보가 미국 등 글로벌 엣지 서버를 통해 처리됩니다.</li>
          </ul>
          <p>국외 이전을 원하지 않는 경우 회원가입 없이 기기 저장 모드로 핵심 기능을 이용하거나, 계정 설정에서 언제든 계정을 삭제할 수 있습니다.</p>
        </section>
        <section>
          <h2>5. 사용자 게임 공개 범위</h2>
          <p>사용자 제작 게임은 작성자의 별도 공개 동의와 운영자 검수를 모두 거쳐 승인된 경우에만 게임 내용과 문항이 공개 라이브러리에 표시됩니다. 가입만으로는 공개에 동의한 것으로 보지 않습니다.</p>
        </section>
        <section>
          <h2>6. 이용자 권리와 문의</h2>
          <p>이용자는 언제든 자신의 행사 플랜과 내 게임을 열람·수정·삭제할 수 있고, <Link href="/account">계정 설정</Link>에서 계정과 서버 데이터를 직접 삭제할 수 있습니다. 개인정보 열람·정정·삭제 등 추가 요청은 {supportEmail ? <><a href={`mailto:${supportEmail}`}>{supportEmail}</a>로 문의할 수 있습니다.</> : "정식 공개 전 설정될 운영자 문의 이메일로 접수할 수 있습니다."}</p>
        </section>
        <section>
          <h2>7. 정책 변경</h2>
          <p>처리 목적, 항목 또는 외부 위탁 내용이 바뀌면 시행 전에 서비스 화면에서 알리고, 필요한 경우 새 동의를 받습니다.</p>
        </section>
      </div>
      <div className={styles.links}><Link href="/terms">서비스 이용약관</Link><Link href="/legal">법적 고지 및 저작권</Link><Link href="/login">로그인으로 돌아가기</Link></div>
    </main>
  );
}
