"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./page.module.css";

const links = [
  ["/admin", "대시보드"], ["/admin/games", "게임 관리"], ["/admin/content", "작업실 · 문항"],
  ["/admin/media", "미디어"], ["/admin/guides", "진행 가이드"], ["/admin/backups", "백업 및 복원"],
];

export default function AdminNav() {
  const path = usePathname();
  return <nav className={styles.nav} aria-label="관리자 메뉴">
    {links.map(([href, label]) => <Link key={href} href={href} prefetch={false}
      aria-current={path === href || (href !== "/admin" && path.startsWith(href + "/")) ? "page" : undefined}>
      {label}
    </Link>)}
  </nav>;
}
