"use client";

import Choices from "@/app/admin/choices";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { itemTargetFor } from "@/data/item-targets";
import type { ManagedGame } from "./content/data";
import styles from "./page.module.css";

type Usage = { runs: number; games: { id: string; planned: number; completed: number; skipped: number }[] };
const periods = [7, 30, 90, 0];

export default function Dashboard({ games, pending }: { games: ManagedGame[] | null; pending: number | null }) {
  const [days, setDays] = useState(30);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("completed");
  const [usage, setUsage] = useState<Usage | null>();
  const [limit, setLimit] = useState(10);
  useEffect(() => {
    let active = true;
    async function load() {
      const result = await createSupabaseBrowserClient().rpc("admin_usage", { p_days: days });
      if (active) setUsage(result.error ? null : result.data);
    }
    void load();
    return () => { active = false; };
  }, [days]);

  const catalog = games ?? [];
  const totals = new Map(usage?.games.map(row => [row.id, row]));
  const ranked = catalog.filter(game => game.name.toLowerCase().includes(query.toLowerCase().trim())).map(game => {
    const stats = totals.get(game.id);
    return { ...game, planned: stats?.planned ?? 0, completed: stats?.completed ?? 0, skipped: stats?.skipped ?? 0 };
  }).sort((a,b) => {
    if (order === "name") return a.name.localeCompare(b.name, "ko");
    if (order === "planned") return b.planned - a.planned;
    if (order === "low") return a.completed - b.completed;
    return b.completed - a.completed || b.planned - a.planned;
  });
  const low = catalog.filter(game => game.count < itemTargetFor({ id: game.id, source: "official" }));
  return <main className={styles.page}>
    <header className={styles.heading}>
      <h1>운영 대시보드</h1>
      <a className={styles.primary} href="/admin/games/new">＋ 게임 등록</a>
    </header>
    {!games && <p role="alert">게임 목록을 불러오지 못했어요. 연결과 관리자 권한을 확인해 주세요.</p>}
    <div className={styles.metrics}>
      <Link href="/admin/games">공식 게임<strong>{games?.length ?? "—"}</strong>공개 {games?.filter(g => g.moderation_status === "published").length ?? "—"}개</Link>
      <Link href="/admin/content">전체 문항<strong>{games?.reduce((n,g) => n+g.count,0).toLocaleString() ?? "—"}</strong>공식 게임 기준</Link>
      <Link href="/admin/games?filter=low">문항 보충 필요<strong>{games ? low.length : "—"}</strong>목표 수량 미달</Link>
      <Link href="/admin/games?filter=pending_review">검수 대기<strong>{pending ?? "—"}</strong>사용자 게임 신청</Link>
    </div>
    <section className={styles.panel}>
      <header className={styles.heading}>
        <h2>공식 게임 이용률</h2>
        <div className={styles.segment}>
          {periods.map(value => <button key={value} aria-pressed={days === value} onClick={() => {
            if (days === value) return;
            setUsage(undefined);
            setDays(value);
          }}>{value ? value + "일" : "전체"}</button>)}
        </div>
      </header>
      <p>서버에 저장된 종료 회차 중 해당 게임을 완료한 회차의 비율입니다. 한 회차에서 같은 게임은 한 번만 셉니다.</p>
      {usage === undefined ? <p role="status">이용 기록을 집계하고 있어요…</p> : !usage ?
        <p role="alert">이용률을 불러오지 못했어요. 관리자 DB 업데이트와 연결을 확인해 주세요.</p> :
        !usage.runs ? <p className={styles.empty}>이 기간에 서버에 저장된 종료 기록이 없습니다. 기기에만 저장한 행사는 집계에서 제외됩니다.</p> : <>
          <div className={styles.controls}>
            <strong>종료 {usage.runs.toLocaleString()}회</strong>
            <input type="search" aria-label="이용률 게임 검색" placeholder="게임 이름 검색" value={query} onChange={e => setQuery(e.target.value)} />
            <Choices label="이용률 정렬" value={order} change={e => setOrder(e)} options={[{value:"completed",label:"이용률 높은 순"},{value:"low",label:"이용률 낮은 순"},{value:"planned",label:"편성 많은 순"},{value:"name",label:"이름순"}]} />
          </div>
          <div className={styles.scroll}>
            <table><thead><tr><th>게임</th><th>편성</th><th>완료</th><th>건너뜀</th><th>이용률</th></tr></thead>
              <tbody>{ranked.slice(0,limit).map(game => {
                const percent = 100 * game.completed / usage.runs;
                return <tr key={game.id}>
                  <td><Link href={"/admin/games?game=" + encodeURIComponent(game.id)}>{game.name}</Link></td>
                  <td>{game.planned}</td><td>{game.completed}</td><td>{game.skipped}</td>
                  <td><div className={styles.bar}><progress max={100} value={percent} aria-label={game.name + " 이용률"} />{percent.toFixed(1)}%</div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          {!ranked.length && <p>일치하는 게임이 없습니다.</p>}
          {ranked.length > limit && <button onClick={() => setLimit(limit + 20)}>더 보기 · {ranked.length - limit}개 남음</button>}
        </>}
    </section>
  </main>;
}
