"use client";

/**
 * [추천 큐시트 결과 로더 (`/create/result`)]
 * - URL 쿼리 또는 임시 행사 초안(`EventDraft`)의 조건을 읽어 `recommendGames()`로 초기 큐시트를 계산하고,
 *   실제 편집 UI(`EditableCue`)로 전달합니다.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useEventDraft, type EventDraft } from "@/components/layout/event-draft";
import { playModeFor, recommendGames, type EventTeam, type RecommendationInput } from "@/engine/recommend";
import { places, type GameDefinition, type Place } from "@/lib/games/game-types";
import { readSelection } from "@/lib/games/question-selection";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import EditableCue from "./editable-cue";
import styles from "./page.module.css";

function validPlace(value: string | null): Place {
  return places.includes(value as Place) ? value as Place : "room";
}

function teamsFromParam(value: string | null): EventTeam[] | undefined {
  if (!value) return undefined;

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return undefined;
    const teams = parsed
      .filter((team): team is EventTeam => Boolean(team) && typeof team === "object" && typeof (team as EventTeam).id === "string" && typeof (team as EventTeam).name === "string")
      .slice(0, 12);
    return teams.length ? teams : undefined;
  } catch {
    return undefined;
  }
}

export default function ResultContent() {
  const params = useSearchParams();
  const { games: catalog, loaded: catalogReady } = useGameCatalog();
  const { games: customGames, loaded: customReady } = useCustomGames();
  const { owner, draft, externalRevision } = useEventDraft();
  const draftId = params.get("draft");
  const selectedId = params.get("game") || undefined;
  const place = validPlace(params.get("place"));
  const peopleParam = params.get("people");
  const peopleValue = Number(peopleParam);
  const people = peopleParam === null || peopleParam === "" || !Number.isFinite(peopleValue) ? 20 : Math.max(0, peopleValue);
  const mode = params.get("mode") === "personal" ? "personal" : params.get("mode") === "both" ? "both" : "team";
  const targetMinutes = Number(params.get("time")) || 90;
  const teams = mode !== "personal" ? teamsFromParam(params.get("teams")) : undefined;

  const input = useMemo<RecommendationInput>(() => ({ place, people, mode, targetMinutes, ...(teams ? { teams } : {}) }), [mode, people, place, targetMinutes, teams]);
  const games = useMemo(() => [...new Map([...catalog, ...customGames].map((game) => [game.id, game])).values()], [catalog, customGames]);
  const cue = useMemo(() => recommendGames(games, input, selectedId), [games, input, selectedId]);
  const selected = games.find(game => game.id === selectedId);
  if (!catalogReady || !customReady || !owner) {
    return <main className={styles.page}><section className={styles.intro}><h1>행사 플랜</h1><p role="status">모임 조건에 맞는 게임을 고르고 있어요…</p></section></main>;
  }
  if (draftId) return <DraftPlan key={owner + draftId + ":" + externalRevision} initial={draft?.id === draftId ? draft : null} games={games} />;
  const cueKey = params.toString();
  const token = params.get("pick");
  const ids = token && selectedId ? readSelection(token,selectedId) : undefined;
  const initialCue = ids ? cue.map(g => g.id === selectedId ? {...g,selectedItemIds:ids} : g) : cue;

  return (
    <main className={styles.page}>
      <div className={styles.contextAction}><Link href={selectedId ? `/create?game=${encodeURIComponent(selectedId)}${token ? "&pick=" + encodeURIComponent(token) : ""}` : "/create"}>‹ 조건 수정</Link></div>
      {selected && !cue.some(game => game.id === selectedId) && <p role="status" className={styles.excluded}>
        {selected.name}은 선택한 장소, 인원 또는 진행 방식과 맞지 않아 제외했어요. 조건을 수정하면 다시 추천받을 수 있어요.
      </p>}
      {token && !ids && <p role="alert">이 탭에 선택 기록이 없어 전체 문항으로 설정됐어요. 저장 전에 문항을 다시 선택해주세요.</p>}
      <EditableCue key={cueKey} initialCue={initialCue} input={input} games={games} />
    </main>
  );
}

function DraftPlan({ initial, games }: { initial: EventDraft | null; games: GameDefinition[] }) {
  // Keep the editor mounted after a successful save removes the temporary copy.
  const [draft] = useState(initial);
  if (draft?.editingConditions) return <main className={styles.page}>
    <Link href="/create">변경 중인 행사 조건 이어서 작성하기 →</Link>
  </main>;
  if (!draft?.plan) return <main className={styles.page}>
    <p>이 임시 행사는 저장되었거나 삭제됐어요.</p>
    <Link href="/cuesheets">내 행사 보기</Link> · <Link href="/create">행사 만들기</Link>
  </main>;
  const { input } = draft.plan;
  const cue = draft.slots.flatMap(slot => {
    const game = games.find(item => item.id === slot.id);
    return game ? [{ ...game, selectedItemIds: slot.selectedItemIds,
      allocatedDuration: slot.allocatedDuration ?? Math.max(5, game.duration),
      reason: slot.reason ?? "직접 담은 게임이에요.",
      playMode: slot.playMode ?? playModeFor(game, input.mode) }] : [];
  });
  if (cue.length !== draft.slots.length) return <main className={styles.page}>
    <p role="alert">일부 게임을 불러올 수 없어 임시 행사를 그대로 보관했어요. 다시 연결하거나 담은 목록을 확인해 주세요.</p>
    <Link href="/create">담은 게임 확인하기</Link>
  </main>;
  return <main className={styles.page}>
    <EditableCue games={games} initialCue={cue} input={input} draft={draft} />
  </main>;
}
