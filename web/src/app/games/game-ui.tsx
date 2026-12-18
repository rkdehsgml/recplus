"use client";

/**
 * [게임 카드 · 상세 화면 공통 UI 조각 모음]
 * - 커버 이미지(`GameCover`), 출처/방송 표시(`GameByline`), 소요시간·인원 배지(`GameFacts`),
 *   링크 공유 버튼(`GameActions`), 목록 필터 쿼리 유지(`useLibraryQuery`)를 제공합니다.
 */
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { getGameCoverSrc } from "@/lib/assets";
import { gamePeopleLabel, gameTeamLabel } from "@/lib/games/game-discovery";
import { gameItemsFor } from "@/lib/games/game-catalog";
import { editorialFor } from "@/lib/games/editorial";
import { gameOriginFor, gameOriginLabels, gameSeriesFor, gameSeriesLabels, type GameDefinition } from "@/lib/games/game-types";
import styles from "./game-ui.module.css";

// Keep discovery filters on internal links. Shared links always use the clean game URL.
export function useLibraryQuery() {
  const params = useSearchParams();
  const query = new URLSearchParams();
  for (const key of ["type", "series", "origin", "context", "people", "time", "condition", "history", "sort", "q", "size", "place", "group"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return query.size ? `?${query}` : "";
}

export function GameCover({ game, sizes = "380px" }: { game: GameDefinition; sizes?: string }) {
  return <Image src={getGameCoverSrc(game)} alt="" sizes={sizes} fill className={styles.cover} />;
}

export function GameByline({ game }: { game: GameDefinition }) {
  const series = [...new Set([...gameSeriesFor(game).map(id => gameSeriesLabels[id]), ...editorialFor(game).shows.map(s => s.program)])];
  const credit = game.source === "custom" ? "내 게임" : game.contributed ? "커뮤니티" : gameOriginLabels[gameOriginFor(game)];
  return <span className={styles.byline}>{[credit, ...series.slice(0,2)].join(" · ")}</span>;
}

export function GameDates({ game }: { game: GameDefinition }) {
  const {trends} = editorialFor(game);
  if (!trends.length) return null;
  return <div className={styles.dates}><span>{trends[0].period} 유행</span></div>;
}

const icons = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2"/></>,
  people: <><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14c3 1 4 3 4 6"/></>,
  team: <><path d="M6 4h12v4a6 6 0 0 1-12 0ZM6 6H2q0 6 5 6m11-6h4q0 6-5 6M12 14v6m-4 0h8"/></>,
  pack: <><rect x="4" y="7" width="16" height="14" rx="3"/><path d="M7 3h10M8 12h8m-8 4h5"/></>,
  share: <path d="M8 10H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2M12 15V2m-4 4 4-4 4 4"/>,
  search: <><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></>,
  filters: <><path d="M3 7h10m5 0h3M3 17h3m5 0h10"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/></>,
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}

export function GameFacts({ game, extraCount }: { game: GameDefinition; extraCount: number }) {
  const count = gameItemsFor(game).length + extraCount;
  return <div className={styles.facts}>
    <span><Icon name="clock"/>{game.duration}분</span><span><Icon name="people"/>{gamePeopleLabel(game)}</span>
    <span><Icon name="team"/>{gameTeamLabel(game)}</span>
    {count > 0 && <span><Icon name="pack"/>문항 {count}개</span>}
  </div>;
}

// Actions stay outside the game link so account actions can be added independently.
export function GameActions({ game }: { game: GameDefinition }) {
  const [notice, setNotice] = useState("");
  if (game.source === "custom") return null;
  async function share() {
    const url = new URL(`/games/${encodeURIComponent(game.id)}`, location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: game.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("링크를 복사했어요");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNotice("링크를 복사하지 못했어요");
    }
  }
  return <div className={styles.actions}>
    <button type="button" aria-label={`${game.name} 공유`} title="게임 공유" onClick={share} onBlur={() => setNotice("")}><Icon name="share" /></button>
    {notice && <span className={styles.message} role="status" onAnimationEnd={() => setNotice("")}>{notice}</span>}
  </div>;
}
