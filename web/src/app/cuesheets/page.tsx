"use client";

/**
 * [내 행사(저장된 큐시트 보관함) 목록 화면 (`/cuesheets`)]
 * - 기기 로컬에 저장된 비회원 큐시트와 로그인 계정의 클라우드 큐시트를 병합해 보여주고,
 *   보관(아카이브)·복원·영구 삭제 및 현장 진행(`/play/[id]`) 진입을 제공합니다.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { guestPlans, type SavedCueSheet } from "@/lib/events/cuesheets";
import {
  archivePlan,
  deleteArchivedPlan,
  restorePlan,
  loadCloudCueSheets,
  mergeCueSheets,
  syncLocalCueSheetsToCloud,
} from "@/lib/events/event-plan-store";
import { placeLabels } from "@/lib/games/game-types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { GameCover } from "@/app/games/game-ui";
import styles from "./page.module.css";

function totalMinutes(cue: SavedCueSheet) {
  return cue.games.reduce((sum, game) => sum + game.allocatedDuration, 0);
}

export default function CueSheetsPage() {
  const [cueSheets, setCueSheets] = useState<SavedCueSheet[]>([]);
  const [filter, setFilter] = useState("전체");
  const [today, setToday] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedCueSheet | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    let generation = 0;
    const dateFrame = window.requestAnimationFrame(() =>
      setToday(new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date())),
    );
    if (!isSupabaseConfigured()) {
      const localFrame = window.requestAnimationFrame(() => {
        setCueSheets(guestPlans(true));
        setLoaded(true);
      });
      return () => {
        window.cancelAnimationFrame(dateFrame);
        window.cancelAnimationFrame(localFrame);
      };
    }
    const supabase = createSupabaseBrowserClient();

    async function loadForSignedInUser() {
      const request = ++generation;
      const { data, error } = await supabase.auth.getUser();
      if (!active || request !== generation) return;

      if (error || !data.user) {
        setCueSheets(guestPlans(true));
        setSignedOut(true);
        setLoaded(true);
        return;
      }

      const initialCloud = await loadCloudCueSheets(true);
      const synced = await syncLocalCueSheetsToCloud(initialCloud);
      const cloud = synced ? await loadCloudCueSheets(true) : initialCloud;
      if (!active || request !== generation) return;

      const merged = mergeCueSheets(cloud, guestPlans(true));
      setCueSheets(merged);
      if (!synced)
        setDeleteError("일부 기기 저장 플랜을 계정에 동기화하지 못했어요. 연결을 확인한 뒤 다시 열어주세요.");
      setSignedOut(false);
      setLoaded(true);
    }

    const frame = window.requestAnimationFrame(() => {
      void loadForSignedInUser();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      if (!session?.user) {
        generation++;
        setCueSheets(guestPlans(true));
        setSignedOut(true);
        setLoaded(true);
        return;
      }
      void loadForSignedInUser();
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(dateFrame);
      window.cancelAnimationFrame(frame);
      listener.subscription.unsubscribe();
    };
  }, []);

  async function remove() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      if (deleteTarget.archivedAt) {
        await deleteArchivedPlan(deleteTarget);
        setCueSheets(cues => cues.filter(cue => cue.id !== deleteTarget.id));
      } else {
        const archived = await archivePlan(deleteTarget);
        setCueSheets(cues => cues.map(cue => cue.id === archived.id ? archived : cue));
      }
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "작업 결과를 확인하지 못했어요. 새로고침해 주세요.");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  async function restore(cue: SavedCueSheet) {
    setDeleting(true);
    setDeleteError("");
    try {
      const next = await restorePlan(cue);
      setCueSheets((cues) => cues.map((c) => (c.id === cue.id ? next : c)));
      setFilter("전체");
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "복원에 실패했어요.");
    } finally {
      setDeleting(false);
    }
  }

  const visible = cueSheets.filter((cue) => {
    if (filter === "보관함") return !!cue.archivedAt;
    if (cue.archivedAt) return false;
    if (filter === "전체") return true;
    if (!cue.scheduledFor) return filter === "일정 미정";
    return filter === "예정" ? cue.scheduledFor >= today : cue.scheduledFor < today;
  });
  return (
    <main className={styles.page}>
      <section className={styles.intro}>
        <div className={styles.titleRow}>
          <h1>내 행사</h1>
          <Link href="/create">＋ 행사 만들기</Link>
        </div>
        <span>
          {!isSupabaseConfigured()
            ? "이 브라우저에 저장된 행사 플랜 " + cueSheets.length + "개"
            : signedOut
              ? "이 기기의 행사를 표시합니다. 로그인하면 계정에 플랜을 저장할 수 있어요."
              : `이 기기와 로그인한 계정에서 불러온 행사 플랜 ${cueSheets.length}개`}
        </span>
      </section>

      {loaded && cueSheets.length > 0 && (
        <div className={styles.filters}>
          {["전체", "예정", "지난 일정", "일정 미정", "보관함"].map((label) => (
            <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {deleteError && (
        <p className={styles.error} role="alert">
          {deleteError}
        </p>
      )}

      {signedOut && !cueSheets.length ? (
        <section className={`${styles.signInEmpty} ${styles.withMascot}`}>
          <span className={styles.perchedMascot} aria-hidden="true"><ParrotMascot pose="sit" /></span>
          <h2>행사 플랜을 보려면 로그인하세요.</h2>
          <p>다른 기기에서 준비한 행사도 계정으로 불러올 수 있어요.</p>
          <Link href="/login">로그인하기</Link>
        </section>
      ) : loaded && visible.length ? (
        <section className={styles.grid}>
          {visible.map((cue) => (
            <article className={styles.card} key={cue.id}>
              <div className={styles.cardTop}>
                <span>
                  {cue.scheduledFor?.replaceAll("-", ". ") || "일정 미정"} · {placeLabels[cue.place]}
                </span>
                {!cue.archivedAt && (
                  <button disabled={deleting} onClick={() => setDeleteTarget(cue)} type="button">
                    보관
                  </button>
                )}
              </div>
              <div className={styles.cardBody}>
                <div>{cue.games[0] && <GameCover game={cue.games[0]} sizes="92px" />}</div>
                <h2>{cue.archivedAt ? cue.name : <Link href={`/cuesheets/${cue.id}`}>{cue.name}</Link>}</h2>
              </div>
              <p>
                {cue.people}명　·　{cue.games.length}게임　·　{totalMinutes(cue)}분
              </p>
              {cue.archivedAt ? (
                <div className={styles.archivedActions}>
                  <button className={styles.restore} disabled={deleting} onClick={() => void restore(cue)}>복원하기</button>
                  <button className={styles.purge} disabled={deleting} onClick={() => setDeleteTarget(cue)}>영구 삭제</button>
                </div>
              ) : (
                <div className={styles.links}>
                  <Link href={`/cuesheets/${cue.id}`}>행사 열기</Link>
                  <Link href={`/cuesheets/${cue.id}?tab=edit`}>편집</Link>
                  <Link href={`/cuesheets/${cue.id}?tab=records`}>기록</Link>
                  <Link href={`/play/${cue.id}`}>진행 ›</Link>
                </div>
              )}
            </article>
          ))}
        </section>
      ) : loaded && cueSheets.length ? (
        <section className={styles.empty}>
          <h2>{filter === "보관함" ? "보관한 행사가 없어요." : "해당하는 행사가 없어요."}</h2>
          <button className={styles.restore} onClick={() => setFilter(filter === "전체" ? "보관함" : "전체")}>
            {filter === "전체" ? "보관함 열기" : "전체 행사 보기"}
          </button>
        </section>
      ) : loaded ? (
        <section className={`${styles.empty} ${styles.withMascot}`}>
          <span className={styles.perchedMascot} aria-hidden="true"><ParrotMascot pose="sit" /></span>
          <h2>저장한 행사 플랜이 없어요.</h2>
          <p>조건을 고르면 추천 게임을 모아 행사 플랜으로 저장할 수 있어요.</p>
          <Link href="/create">첫 행사 준비하기</Link>
        </section>
      ) : (
        <section className={styles.loading}>행사 플랜을 불러오고 있어요…</section>
      )}
      <ConfirmDialog
        cancelLabel="유지하기"
        confirmLabel={deleteTarget?.archivedAt ? "영구 삭제" : "보관하기"}
        description={
          deleteTarget?.archivedAt
            ? `“${deleteTarget.name}” 행사와 선택 문항 목록, 진행 상태, 메모와 후기가 함께 삭제됩니다. 복원할 수 없어요. 원본 게임과 문항은 유지됩니다.`
            : deleteTarget
            ? `“${deleteTarget.name}” 행사 플랜을 목록에서 보관합니다. 이미 남긴 진행 기록은 삭제하지 않아요.`
            : ""
        }
        isConfirming={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void remove()}
        open={Boolean(deleteTarget)}
        title={deleteTarget?.archivedAt ? "행사를 영구 삭제할까요?" : "행사 플랜을 보관할까요?"}
      />
    </main>
  );
}
