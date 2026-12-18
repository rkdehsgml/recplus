"use client";

/**
 * [상단 공통 내비게이션 헤더]
 * - 주요 메뉴(게임 찾기, 내 행사), 로그인/계정 드롭다운, 관리자 콘솔 진입 링크를 렌더링합니다.
 * - 상단 메뉴 항목을 추가하거나 이름을 바꾸고 싶을 때 아래 `navItems` 배열을 수정하세요.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/ui/brand-logo";
import styles from "./site-header.module.css";
import SiteDotWave from "./site-dot-wave";

const navItems = [
  { href: "/games", label: "게임 찾기" },
  { href: "/cuesheets", label: "내 행사" },
];

function isCurrent(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let previousY = window.scrollY;
    let frame = 0;

    function syncHeader() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const nextY = window.scrollY;
        const delta = nextY - previousY;
        setScrolled(nextY > 8);
        if (nextY < 80 || delta < -5) setHidden(false);
        else if (nextY > 120 && delta > 5 && !menuOpen) setHidden(true);
        previousY = nextY;
      });
    }

    window.addEventListener("scroll", syncHeader, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncHeader);
      window.cancelAnimationFrame(frame);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    let active = true;

    async function syncAdminStatus(userId: string | undefined) {
      if (!userId) {
        setIsAdmin(false);
        return;
      }

      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
      if (active) setIsAdmin(data?.role === "admin");
    }

    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      setEmail(error ? null : data.user?.email ?? null);
      setAuthReady(true);
      void syncAdminStatus(error ? undefined : data.user?.id);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
      setAuthReady(true);
      void syncAdminStatus(session?.user.id);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen && !accountMenuOpen) return;
    function close() { setMenuOpen(false); setAccountMenuOpen(false); }
    function outside(event: PointerEvent | FocusEvent) {
      if (!header.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (menuOpen) toggle.current?.focus();
      else header.current?.querySelector<HTMLButtonElement>('[aria-label="계정 메뉴"]')?.focus();
      close();
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [menuOpen, accountMenuOpen]);

  async function signOut() {
    setSigningOut(true);
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setEmail(null);
    setIsAdmin(false);
    setSigningOut(false);
    setMenuOpen(false);
    setAccountMenuOpen(false);

    if (pathname.startsWith("/admin")) {
      router.replace("/");
      router.refresh();
      return;
    }

    router.refresh();
  }

  // 진행 중에는 타이머와 점수판에 집중할 수 있도록 별도 진행 화면을 유지합니다.
  if (pathname.startsWith("/play/")) return null;

  return (
    <>
    <SiteDotWave library={pathname === "/games"} />
    <header ref={header} className={`${styles.header} ${scrolled ? styles.scrolled : ""} ${hidden ? styles.hidden : ""}`}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }} aria-label="레크플러스 홈">
          <BrandLogo size="md" />
        </Link>

        <div className={styles.mobileLinks}>
          <Link href="/games" aria-current={isCurrent(pathname, "/games") ? "page" : undefined} onClick={() => setMenuOpen(false)}>게임 찾기</Link>
          <Link href="/cuesheets" aria-current={isCurrent(pathname, "/cuesheets") ? "page" : undefined} onClick={() => setMenuOpen(false)}>내 행사</Link>
        </div>
        <button
          ref={toggle}
          className={styles.menuButton}
          type="button"
          aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => { setMenuOpen(current => !current); setAccountMenuOpen(false); }}
        >
          <i /><i />
        </button>

        <nav className={`${styles.navigation} ${menuOpen ? styles.open : ""}`} id="main-navigation" aria-label="주요 메뉴">
          {navItems.map((item) => (
            <Link
              className={isCurrent(pathname, item.href) ? styles.current : ""}
              aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
              href={item.href}
              key={item.href}
              onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}
            >
              {item.label}
            </Link>
          ))}
          <Link className={styles.createButton} href="/create" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>＋ 행사 만들기</Link>
          {!isSupabaseConfigured() ? <span>기기 저장 모드</span> : authReady ? (
            email ? (
              <div className={styles.accountMenu}>
                <button
                  className={styles.accountTrigger}
                  type="button"
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  aria-label="계정 메뉴"
                  onClick={() => setAccountMenuOpen((current) => !current)}
                >
                  <span>{email.slice(0, 1).toUpperCase()}</span>
                  <b>계정</b>
                </button>
                {accountMenuOpen && (
                  <div className={styles.accountPanel} role="menu">
                    <p title={email}>{email}</p>
                    {isAdmin && <>
                      <Link href="/admin" role="menuitem" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>관리자 대시보드</Link>
                      <Link href="/admin/content" prefetch={false} role="menuitem" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>콘텐츠 관리</Link>
                    </>}
                    <Link href="/games/new" role="menuitem" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>내 게임 만들기</Link>
                    <Link href="/account" role="menuitem" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>계정 설정</Link>
                    <button type="button" role="menuitem" onClick={signOut} disabled={signingOut}>{signingOut ? "로그아웃 중…" : "로그아웃"}</button>
                  </div>
                )}
              </div>
            ) : (
              pathname !== "/login" && <Link className={styles.signInButton} href="/login" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>로그인</Link>
            )
          ) : <span className={styles.authLoading} aria-label="로그인 상태 확인 중" />}
        </nav>
      </div>
    </header>
    </>
  );
}
