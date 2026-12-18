"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import QuestionFlag from "@/app/admin/question-flag";
import { type AdminAccess } from "@/lib/admin/admin-access";
import { editorAccess } from "@/lib/admin/admin-queue";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import QueueStatus from "./queue-status";
import { type CopyFields } from "./quick-editor";
import Studio from "./studio";
import styles from "./page.module.css";

type GameStatus = "archived" | "draft" | "pending_review" | "published" | "rejected";
type DashboardFilter = "low" | "trash" | "all" | GameStatus;
type ManagedGame = CopyFields & { flagged: boolean | null; trashed_at: string | null; id: string; itemCount: number; moderation_status: GameStatus; name: string; reviewed_at: string | null; source: "official" | "user"; submitted_at: string | null; updated_at: string; visibility: "private" | "public" | "unlisted" };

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
      const {data:flags,error:flagError} = await supabase.rpc("admin_question_flags");
      const marked = !flagError && Array.isArray(flags) ? new Set<string>(flags) : null;
      const rows: ManagedGame[] = [];
      for (;;) {
        const { data, error } = await supabase.from("games")
          .select("trashed_at, id, name, description, host_script, rule_steps, source, visibility, moderation_status, updated_at, submitted_at, reviewed_at, game_items(count)")
          .order("updated_at", { ascending: false }).order("id").range(rows.length, rows.length + 499);
        if (error) throw error;
        rows.push(...data.map(({ game_items, ...game }) => ({ ...game, flagged: marked?.has(game.id) ?? null, itemCount: game_items[0].count })));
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

  async function changeStatus(game: ManagedGame, next: "archived" | "draft") {
    if (!window.confirm(next==="draft" ? "비공개 개발 중으로 변경할까요?" : "게임을 비공개로 보관할까요?")) return;
    const { error } = await createSupabaseBrowserClient().from("games")
      .update({moderation_status:next,visibility:"private",reviewed_at:new Date().toISOString()})
      .eq("id",game.id).eq("updated_at",game.updated_at).select("id").single();
    if (error) return setNotice("상태를 변경할 수 없어요. 새로고침 후 다시 확인하세요.");
    setNotice("게임을 비공개로 변경했어요.");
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
    game.flagged);
  function byFilter(value: DashboardFilter) {
    if (value === "all") return games;
    if (value === "trash") return trash;
    if (value === "low") return low;
    return games.filter(game => game.moderation_status === value);
  }
  const visible = byFilter(filter).filter(game => game.name.toLowerCase().includes(query.trim().toLowerCase()));
  const current = visible.find(game => game.id === selected) ?? visible[0];
  const labels = { ...statusLabel, low: "문항 부족", all: "전체", trash: "휴지통" };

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
        const unknown = value === "low" && games.some(g => g.flagged === null);
        return <button key={value} data-status={value} aria-pressed={filter === value}
          onClick={() => {setFilter(value);setQuery("");}}>
          <span>{labels[value]}</span>
          <b>{unknown ? "—" : loadingGames && !allGames.length ? "…" : count}</b>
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
            {game.flagged && <small><b data-status="low">⚑ 문항 부족</b></small>}
          </button>)}
          {!visible.length && <p>{loadingGames ? "불러오는 중…" : "일치하는 게임이 없습니다."}</p>}
        </div>
      </section>
      {current && <section className={styles.panel}>
        {!current.trashed_at && <div className={styles.readiness}>
          <b data-status={current.moderation_status}>{statusLabel[current.moderation_status]}</b>
          <span>{current.itemCount}문항</span>
          {current.source === "official" && <>
            <Link href={"/admin/content?game="+encodeURIComponent(current.id)}>작업실 열기 →</Link>
            <QuestionFlag key={current.id} game={current} disabled={loadingGames} refresh={async () => {
              setSelected(current.id);
              if (filter === "published" || filter === "low") setFilter("all");
              setNotice("문항 부족 표시와 공개 상태를 반영했어요.");
              await loadGames();
            }} />
          </>}
        </div>}
        {current.trashed_at ? <>
          <h2>{current.name}</h2>
          <p>비공개 초안으로 복원하면 다시 편집할 수 있어요.</p>
          <button onClick={() => void toggleTrash(current)}>복원</button>
        </> : <>
          {current.source === "official" ?
            <Studio compact initial={current.id} key={current.id+current.updated_at} onPublished={async()=>{
              setFilter("all");setQuery("");setSelected(current.id);setNotice("작업본을 공개했어요.");await loadGames();
            }}/> :
            <><h2>{current.name}</h2><p>{current.description}</p>
              <Link className={styles.primary} href={`/admin/games/${current.id}/edit`}>사용자 게임 검토</Link></>}
          <div className={styles.management}>
            <small>{statusLabel[current.moderation_status]} · {new Date(current.updated_at).toLocaleString("ko-KR")} 수정</small>
            {current.moderation_status === "published" && <Link href={`/games/${current.id}`}>공개 화면</Link>}
            {current.source === "official" && <button onClick={() => void duplicate(current)}>복제</button>}
            {current.source === "official" && current.moderation_status !== "draft" && <button onClick={() => void changeStatus(current,"draft")}>개발 중으로 · 비공개</button>}
            {current.moderation_status !== "archived" && <button onClick={() => void changeStatus(current,"archived")}>보관</button>}
            {current.source === "official" && <button className={styles.danger} onClick={() => void toggleTrash(current)}>휴지통</button>}
          </div>
        </>}
      </section>}
    </div>
  </main>;
}
