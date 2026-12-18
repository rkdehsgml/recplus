import Link from "next/link";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <span className={styles.mascot} aria-hidden="true">
          <ParrotMascot pose="tilt" />
        </span>
        <p className={styles.code}>404</p>
        <h1>찾으시는 페이지가 없어요.</h1>
        <p>주소가 바뀌었거나 삭제된 화면일 수 있어요. 홈이나 게임 라이브러리에서 다시 찾아보세요.</p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/">홈으로 이동</Link>
          <Link className={styles.secondary} href="/games">게임 찾아보기</Link>
        </div>
      </section>
    </main>
  );
}
