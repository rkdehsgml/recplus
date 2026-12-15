import LoginForm from "./login-form";
import styles from "./page.module.css";

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? "인증 링크가 만료됐거나 유효하지 않아요. 새 링크를 요청해주세요." : undefined;

  return (
    <main className={styles.page}>
      <section className={styles.intro}>
        <h1>어디서든<br /><em>내 행사 그대로.</em></h1>
        <p className={styles.description}>로그인하면 준비한 행사와 내 게임을 다른 기기에서도 열 수 있어요.</p>
        <ul className={styles.benefits}>
          <li><span>✓</span> 저장한 행사 플랜을 모든 기기에서 이어보기</li>
          <li><span>✓</span> 로그인한 계정만 내 플랜에 접근</li>
          <li><span>✓</span> 이메일과 비밀번호로 안전하게 로그인</li>
        </ul>
        <p className={styles.securityNote}><span>✦</span> 인증 링크와 비밀번호 로그인은 Supabase Auth로 안전하게 처리합니다.</p>
      </section>
      <section className={styles.authCard}>
        <LoginForm initialError={message} />
      </section>
    </main>
  );
}
