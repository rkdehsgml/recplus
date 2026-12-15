"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { recommendGames, type RecommendationInput } from "@/engine/recommend";
import { places, type Place } from "@/lib/game-types";
import { useGameCatalog } from "@/lib/use-game-catalog";
import { useCustomGames } from "@/lib/use-custom-games";
import type { EventTeam } from "@/engine/recommend";
import { readSelection } from "@/lib/question-selection";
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
  if (!catalogReady || !customReady) {
    return <main className={styles.page}><section className={styles.intro}><h1>행사 플랜</h1><p role="status">모임 조건에 맞는 게임을 고르고 있어요…</p></section></main>;
  }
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
