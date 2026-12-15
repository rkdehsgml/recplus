"use client";

import { itemTargetFor } from "@/data/item-targets";
import QueueStatus from "./queue-status";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { editorAccess } from "@/lib/admin-queue";
import { type AdminAccess } from "@/lib/admin-access";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import QuickEditor, { type CopyFields } from "./quick-editor";
import styles from "./page.module.css";

type GameStatus = "archived" | "draft" | "pending_review" | "published" | "rejected";
type DashboardFilter = "low" | "trash" | "all" | GameStatus;
type ManagedGame = CopyFields & { trashed_at: string | null; id: string; itemCount: number; moderation_status: GameStatus; name: string; reviewed_at: string | null; source: "official" | "user"; submitted_at: string | null; updated_at: string; visibility: "private" | "public" | "unlisted" };

const statusLabel: Record<GameStatus, string> = { archived: "보관됨", draft: "개발 중", pending_review: "검수 대기", published: "공개 중", rejected: "검토 보류" };
const filters: DashboardFilter[] = ["all", "published", "draft", "archived", "pending_review", "rejected", "low", "trash"];

export default function AdminContent({ initialFilter, initialGame }: { initialFilter: string; initialGame: string }) {
  const [selected, setSelected] = useState(initialGame);
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [query, setQuery] = useState("");
  const [allGames, setGames] = useState<ManagedGame[]>([]);
  const [loadingGames, setLoadingGames] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<DashboardFilter>(filters.find(value => value === initialFilter) ?? "all");

  const loadGames = useCallback(async () => {
    setLoadingGames(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const rows: ManagedGame[] = [];
      for (;;) {
        const { data, error } = await supabase.from("games")
          .select("trashed_at, id, name, description, host_script, rule_steps, source, visibility, moderation_status, updated_at, submitted_at, reviewed_at, game_items(count)")
          .order("updated_at", { ascending: false }).order("id").range(rows.length, rows.length + 499);
        if (error) throw error;
        rows.push(...data.map(({ game_items, ...game }) => ({ ...game, itemCount: game_items[0].count })));
        if (data.length < 500) break;
      }
      setGames(rows);
    } catch {
      setNotice("게임 관리 정보를 불러오지 못했어요. 연결과 관리자 설정을 확인해주세요.");
    } finally {
      setLoadingGames(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void editorAccess().then((result) => {
      if (!active) return;
      setAccess(result);
      if (result.status === "admin") void loadGames();
    });
    const reload = () => void loadGames();
    window.addEventListener("recplus:game-synced", reload);
    return () => { active = false; window.removeEventListener("recplus:game-synced", reload); };
  }, [loadGames]);

  async function changeStatus(game: ManagedGame, next: "archived" | "published" | "draft") {
    if (next === "published" && game.source === "user") {
      setNotice("사용자 신청은 검토 화면에서 공개 동의와 메모를 확인한 뒤 승인해주세요.");
      return;
    }
    const publishing = next === "published";
    if (!window.confirm(next === "draft" ? "개발 중으로 변경하고 공개 목록에서 숨길까요?" : publishing ? `“${game.name}”을 라이브러리에 공개할까요?` : `“${game.name}”을 보관할까요? 공개 라이브러리에서는 숨겨집니다.`)) return;
    setNotice("");
    const now = new Date().toISOString();
    const { error } = await createSupabaseBrowserClient().from("games").update(publishing
      ? { moderation_status: "published", visibility: "public", published_at: now, reviewed_at: now }
      : { moderation_status: next, visibility: "private", reviewed_at: now }).eq("id", game.id).eq("updated_at", game.updated_at).select("id").single();
    if (error) { setNotice("상태를 변경할 수 없어요. 새로고침 후 다시 확인하세요."); return; }
    setNotice(next === "draft" ? "개발 중으로 변경했어요." : publishing ? "게임을 공개했어요." : "게임을 보관했어요.");
    setSelected(game.id);
    if (filter !== "all") setFilter(next);
    await loadGames();
  }

  async function toggleTrash(game: ManagedGame) {
    const restore = Boolean(game.trashed_at);
    const action = restore ? "비공개 초안으로 복원" : "휴지통으로 이동";
    if (!window.confirm(`“${game.name}”을 ${action}할까요? 기존 기록과 문항은 유지됩니다.`)) return;
    const { error } = await createSupabaseBrowserClient().from("games").update({
      trashed_at: restore ? null : new Date().toISOString(),
      visibility: "private",
      moderation_status: restore ? "draft" : "archived",
    }).eq("id", game.id).eq("updated_at", game.updated_at).eq("source", "official").select("id").single();
    if (error) return setNotice("다른 기기의 변경사항과 연결 상태를 확인하고 새로고침하세요.");
    setNotice(`${game.name} · ${action} 완료`);
    await loadGames();
  }

  async function duplicate(game: ManagedGame) {
    if (!window.confirm("기본 정보와 문항을 비공개 초안으로 복제할까요?")) return;
    const { error } = await createSupabaseBrowserClient().rpc("copy_official_game", {
      p_id: game.id, p_updated: game.updated_at,
    });
    if (error) return setNotice("복제하지 못했어요. 새로고침 후 확인해 주세요.");
    setFilter("draft");
    setQuery("");
    setNotice("게임을 복제했어요.");
    await loadGames();
  }

  const games = useMemo(() => allGames.filter(game => !game.trashed_at), [allGames]);
  const trash = allGames.filter(game => game.trashed_at);
  const low = games.filter(game => game.source === "official" &&
    game.itemCount < itemTargetFor({ id: game.id, source: "official" }));
  function byFilter(value: DashboardFilter) {
    if (value === "all") return games;
    if (value === "trash") return trash;
    if (value === "low") return low;
    return games.filter(game => game.moderation_status === value);
  }
  const visible = byFilter(filter).filter(game => game.name.toLowerCase().includes(query.trim().toLowerCase()));
  const current = visible.find(game => game.id === selected) ?? visible[0];
  const labels = { ...statusLabel, low: "보충 필요", all: "전체", trash: "휴지통" };

  if (!access) return <main className={styles.state}>관리자 권한을 확인하고 있어요…</main>;
  if (access.status === "signed-out") return <main className={styles.state}><span>🔐</span><h1>관리자 로그인이 필요해요.</h1><p>게임을 등록하고 공개 상태를 바꾸려면 먼저 로그인해주세요.</p><Link href="/login">로그인하기 →</Link></main>;
  if (access.status === "not-admin") return <main className={styles.state}><span>🛠️</span><h1>관리자 권한을 연결해주세요.</h1><p>현재 계정은 콘텐츠 관리 권한이 없어요. Supabase SQL Editor에서 이 계정의 UUID를 관리자 역할에 한 번만 등록하면 됩니다.</p><code>{access.userId}</code></main>;

  return <main className={styles.page}>
    <header className={styles.heading}>
      <h1>게임 관리</h1>
      <a className={styles.primary} href="/admin/games/new">＋ 공식 게임 등록</a>
    </header>
    <QueueStatus owner={access.userId} />
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    <section className={styles.summary} aria-label="게임 상태">
      {filters.map(value => {
        const count = byFilter(value).length;
        return <button key={value} data-status={value} aria-pressed={filter === value}
          onClick={() => {setFilter(value);setQuery("");}}>
          <span>{labels[value]}</span>
          <b>{loadingGames && !allGames.length ? "…" : count}</b>
          <i aria-hidden><em style={{width: (count / Math.max(1,value === "trash" ? allGames.length : games.length) * 100) + "%"}} /></i>
        </button>;
      })}
    </section>
    <div className={styles.workspace}>
      <section className={styles.sidebar}>
        <input type="search" aria-label="게임 이름 검색" placeholder="게임 이름 검색" value={query} onChange={e => setQuery(e.target.value)} />
        <div className={styles.controls}>
          <strong aria-live="polite">{labels[filter]} · {visible.length}개</strong>
          <button disabled={loadingGames} onClick={() => void loadGames()}>새로고침</button>
        </div>
        <div className={styles.list} key={filter + query}>
          {visible.map(game => <button key={game.id} aria-pressed={current?.id === game.id} onClick={() => setSelected(game.id)}>
            <strong>{game.name}</strong>
            <small><b data-status={game.trashed_at ? "trash" : game.moderation_status}>{game.trashed_at ? "휴지통" : statusLabel[game.moderation_status]}</b> · {game.source === "official" ? "공식" : "사용자"} · 문항 {game.itemCount}개</small>
            {game.source === "official" && <progress aria-label="목표 문항 수 대비 등록 문항 수" value={game.itemCount} max={itemTargetFor({id:game.id,source:"official"})} />}
          </button>)}
          {!visible.length && <p>{loadingGames ? "불러오는 중…" : "일치하는 게임이 없습니다."}</p>}
        </div>
      </section>
      {current && <section className={styles.panel}>
        {!current.trashed_at && <div className={styles.readiness}>
          <b data-status={current.moderation_status}>{statusLabel[current.moderation_status]}</b>
          <span>{current.itemCount}문항</span>
          {current.source === "official" && <>
            <progress aria-label="문항 준비율" value={current.itemCount} max={itemTargetFor({id:current.id,source:"official"})} />
            <Link href={"/admin/content?game="+encodeURIComponent(current.id)}>목표 {itemTargetFor({id:current.id,source:"official"})}개 · 문항 관리 →</Link>
          </>}
        </div>}
        {current.trashed_at ? <>
          <h2>{current.name}</h2>
          <p>비공개 초안으로 복원하면 다시 편집할 수 있어요.</p>
          <button onClick={() => void toggleTrash(current)}>복원</button>
        </> : <>
          {current.source === "official" ?
            <QuickEditor key={current.id + current.updated_at} game={current} owner={access.userId} reload={async () => {
              setSelected(current.id);
              setQuery("");
              setNotice("게임 내용을 저장했어요.");
              await loadGames();
            }} /> :
            <><h2>{current.name}</h2><p>{current.description}</p>
              <Link className={styles.primary} href={`/admin/games/${current.id}/edit`}>사용자 게임 검토</Link></>}
          <div className={styles.management}>
            <small>{statusLabel[current.moderation_status]} · {new Date(current.updated_at).toLocaleString("ko-KR")} 수정</small>
            {current.moderation_status === "published" && <Link href={`/games/${current.id}`}>공개 화면</Link>}
            {current.source === "official" && <button onClick={() => void duplicate(current)}>복제</button>}
            {current.source === "official" && current.moderation_status !== "published" && <button onClick={() => void changeStatus(current,"published")}>공개</button>}
            {current.source === "official" && current.moderation_status !== "draft" && <button onClick={() => void changeStatus(current,"draft")}>개발 중으로</button>}
            {current.moderation_status !== "archived" && <button onClick={() => void changeStatus(current,"archived")}>보관</button>}
            {current.source === "official" && <button className={styles.danger} onClick={() => void toggleTrash(current)}>휴지통</button>}
          </div>
        </>}
      </section>}
    </div>
  </main>;
}
