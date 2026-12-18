"use client";

/**
 * [저장된 개별 행사 상세 · 재편집 · 진행 기록 화면 (`/cuesheets/[id]`)]
 * - 큐시트 구성 확인 및 수정, 다른 행사로 복제(`copyPlan`), 사전 메모 및 회차별 진행 일지(`event-journal`)를 다룹니다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copyPlan, guestPlans, type SavedCueSheet } from "@/lib/events/cuesheets";
import { loadJournal, saveEntry, type Journal, type JournalEntry } from "@/lib/events/event-journal";
import { loadCloudCueSheet, persistPlan } from "@/lib/events/event-plan-store";
import { loadPlaySession } from "@/lib/events/play-session";
import { loadCloudPlaySession } from "@/lib/events/play-session-store";
import { placeLabels } from "@/lib/games/game-types";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { GameCover } from "@/app/games/game-ui";
import EditableCue from "@/app/create/result/editable-cue";
import editor from "@/app/create/result/page.module.css";
import s from "./page.module.css";

export default function EventDetail({ id, tab }: { id: string; tab: string }) {
  const [cue, setCue] = useState<SavedCueSheet>();
  const [journal, setJournal] = useState<Journal>();
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { games } = useGameCatalog();
  const { games: custom } = useCustomGames();

  useEffect(() => {
    let alive = true;
    async function load() {
      const guest = guestPlans().find((c) => c.id === id);
      const plan = guest ?? (isSupabaseConfigured() ? await loadCloudCueSheet(id) : null);
      if (!plan) throw Error("행사를 찾을 수 없어요. 저장한 계정과 기기를 확인해 주세요.");
      if (!alive) return;
      setCue(plan);
      const [book, session] = await Promise.all([
        loadJournal(plan),
        plan.ownerId ? loadCloudPlaySession(id) : null,
      ]);
      if (!alive) return;
      setActive(Boolean(session || loadPlaySession(id)));
      setJournal(book);
    }
    void load().catch((e) => {
      if (alive) setError(e.message);
    });
    const listener = isSupabaseConfigured()
      ? createSupabaseBrowserClient().auth.onAuthStateChange((event) => {
          if (event === "SIGNED_OUT") {
            alive = false;
            setCue(undefined);
            setJournal(undefined);
            router.replace("/cuesheets");
          }
        })
      : undefined;
    return () => {
      alive = false;
      listener?.data.subscription.unsubscribe();
    };
  }, [id, router]);

  const path = "/cuesheets/" + id;
  if (!cue)
    return (
      <main className={s.page}>
        <Link href="/cuesheets">‹ 내 행사</Link>
        <h2>{error || "행사를 여는 중…"}</h2>
      </main>
    );
  if (tab === "edit")
    return (
      <main className={editor.page}>
        <div className={editor.contextAction}>
          <Link href={path}>‹ 행사로 돌아가기</Link>
        </div>
        {active && (
          <p className={editor.excluded}>이미 시작한 회차는 유지됩니다. 변경사항은 새로 시작할 때 적용돼요.</p>
        )}
        <EditableCue games={[...custom, ...games]} existing={cue} initialCue={cue.games} input={cue} />
      </main>
    );

  async function duplicate() {
    if (!cue) return;
    setBusy(true);
    try {
      const { saved } = await persistPlan(copyPlan(cue), isSupabaseConfigured());
      router.push("/cuesheets/" + saved.id + "?tab=edit");
    } catch (e) {
      setError(e instanceof Error ? e.message : "복제하지 못했어요.");
      setBusy(false);
    }
  }
  const runs =
    journal?.entries
      .filter((e) => e.body.kind === "run")
      .sort((a, b) =>
        a.body.kind === "run" && b.body.kind === "run" ? b.body.date.localeCompare(a.body.date) : 0,
      ) ?? [];
  const overview: JournalEntry = journal?.entries.find((e) => e.key === "overview") ?? {
    key: "overview",
    revision: 0,
    body: { kind: "overview", memo: "", review: "" },
  };
  const total = cue.games.reduce((sum, g) => sum + g.allocatedDuration, 0);
  return (
    <main className={s.page}>
      <Link href="/cuesheets">‹ 내 행사</Link>
      <header className={s.hero}>
        <div>
          <span>
            {cue.scheduledFor?.replaceAll("-", ". ") || "일정 미정"} · {placeLabels[cue.place]}
          </span>
          <h1>{cue.name}</h1>
          <p>
            {cue.people}명　·　{cue.games.length}게임　·　{total}분
          </p>
        </div>
        <div className={s.controls}>
          <Link className={s.primary} href={"/play/" + id}>
            {active ? "이어서 진행" : runs.length ? "새 회차 시작" : "진행 시작"}
          </Link>
          <Link href={path + "?tab=edit"}>행사 편집</Link>
          <button type="button" disabled={busy} onClick={duplicate}>
            {busy ? "복제 중…" : "복제"}
          </button>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      <nav className={s.tabs}>
        <Link href={path} aria-current={!tab ? "page" : undefined}>
          개요
        </Link>
        <Link href={path + "?tab=records"} aria-current={tab === "records" ? "page" : undefined}>
          진행 기록 {runs.length || ""}
        </Link>
        <Link href={path + "?tab=notes"} aria-current={tab === "notes" ? "page" : undefined}>
          메모와 후기
        </Link>
      </nav>
      {!tab && (
        <section className={s.panel}>
          <h2>진행 순서</h2>
          {cue.games.map((g, i) => (
            <div className={s.row} key={g.planItemId}>
              <div className={s.cover}>
                <GameCover game={g} sizes="82px" />
              </div>
              <div>
                <small>
                  {i + 1}번째 · {g.playMode === "team" ? "팀전" : "개인전"}
                  {g.selectedItemIds && " · " + g.selectedItemIds.length + "문항 선택"}
                </small>
                <strong>{g.name}</strong>
              </div>
              <span>{g.allocatedDuration}분</span>
            </div>
          ))}
          <Link href={path + "?tab=edit"}>순서와 시간 편집 ›</Link>
        </section>
      )}
      {tab && journal && (
        <p className={s.info}>
          {journal.local ? "이 기기의 브라우저에만 저장됩니다." : "내 계정에 비공개로 저장됩니다."} 메모와 후기는
          참가자에게 공개되지 않아요.
        </p>
      )}
      {tab === "records" && journal && !runs.length && (
        <section className={s.panel}>
          <h2>아직 완료한 회차가 없어요.</h2>
          <p>진행 화면에서 행사를 마치면 게임별 결과와 점수가 여기에 남아요.</p>
        </section>
      )}
      {journal &&
        (tab === "notes" ? [overview] : tab === "records" ? runs : []).map((entry) => (
          <Notes key={entry.key} entry={entry} cue={cue} local={journal.local} />
        ))}
    </main>
  );
}

function Notes({ entry, cue, local }: { entry: JournalEntry; cue: SavedCueSheet; local: boolean }) {
  const [value, setValue] = useState(entry);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const b = value.body;
  function update(body: JournalEntry["body"]) {
    setNotice("");
    setValue({ ...value, body });
  }
  async function save() {
    setBusy(true);
    try {
      setValue(await saveEntry(cue, value, local));
      setNotice(local ? "이 기기에 저장했어요." : "저장했어요.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.panel}>
      <fieldset disabled={busy}>
        {!local && value.deviceOnly && <p>이 기기에 남긴 기록이에요. 기록 저장을 누르면 계정에 저장됩니다.</p>}
        {b.kind === "overview" ? (
          <>
            <h2>행사 메모</h2>
            <textarea
              aria-label="행사 메모"
              maxLength={5000}
              placeholder="준비물, 역할 분담, 챙길 사항을 남겨 보세요."
              value={b.memo}
              onChange={(e) => update({ ...b, memo: e.target.value })}
            />
          </>
        ) : (
          <>
            <small>
              {new Date(b.date).toLocaleString("ko-KR")} 종료 · {b.people}명 계획
            </small>
            <h2>{b.title}</h2>
            <p>
              완료 {b.games.filter((g) => g.status === "completed").length} · 건너뜀{" "}
              {b.games.filter((g) => g.status === "skipped").length}
            </p>
            {b.scores.length > 0 && (
              <div className={s.scores}>
                {b.scores.map((t, i) => (
                  <span key={i}>
                    {t.name}　{t.score}점
                  </span>
                ))}
              </div>
            )}
            {b.games.map((g, i) => (
              <div className={s.result} key={i}>
                <strong>{g.name}</strong>
                <small>
                  배정 {g.minutes}분 · {{ completed: "완료", skipped: "건너뜀", pending: "미진행" }[g.status]}
                </small>
                {g.status === "completed" && (
                  <details open={!!g.review || undefined}>
                    <summary>게임 후기</summary>
                    <textarea
                      maxLength={500}
                      aria-label={g.name + " 후기"}
                      value={g.review}
                      placeholder="다음에도 진행하고 싶나요?"
                      onChange={(e) =>
                        update({
                          ...b,
                          games: b.games.map((item, j) => (i === j ? { ...item, review: e.target.value } : item)),
                        })
                      }
                    />
                  </details>
                )}
              </div>
            ))}
          </>
        )}
        <h2>{b.kind === "run" ? "이번 회차 후기" : "행사 후기"}</h2>
        <textarea
          aria-label="후기"
          maxLength={5000}
          value={b.review}
          placeholder="좋았던 순간이나 다음에 바꿀 점을 기록하세요."
          onChange={(e) => update({ ...b, review: e.target.value })}
        />
        <div className={s.controls}>
          <button className={s.primary} onClick={save}>
            {busy ? "저장 중…" : "기록 저장"}
          </button>
          <span role="status">{notice}</span>
        </div>
      </fieldset>
    </section>
  );
}
