"use client";

/**
 * [홈 히어로 추천 게임 카드 덱 슬라이더]
 * - 자동 전환(6.5초), 마우스/터치 스와이프, 좌우 방향키 조작을 지원하는 대표 게임 미리보기 카드입니다.
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getGameCoverSrc } from "@/lib/assets";
import { gamePeopleLabel, gameTeamLabel } from "@/lib/games/game-discovery";
import type { GameDefinition } from "@/lib/games/game-types";
import styles from "../page.module.css";

type FeaturedGameDeckProps = {
  games: GameDefinition[];
};

export function FeaturedGameDeck({ games }: FeaturedGameDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const pointerStartX = useRef<number | null>(null);
  const didSwipe = useRef(false);
  const gameCount = games.length;

  useEffect(() => {
    if (gameCount < 2 || stopped || isPaused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % gameCount);
    }, 6500);

    return () => window.clearInterval(timer);
  }, [gameCount, isPaused, stopped]);

  if (!gameCount) return null;

  const orderedGames = games.map((game, index) => ({
    game,
    offset: (index - activeIndex + gameCount) % gameCount,
  })).sort((a, b) => b.offset - a.offset);

  const showPrevious = () => setActiveIndex((current) => (current - 1 + gameCount) % gameCount);
  const showNext = () => setActiveIndex((current) => (current + 1) % gameCount);
  const handlePointerDown = (clientX: number) => {
    pointerStartX.current = clientX;
    didSwipe.current = false;
  };
  const handlePointerUp = (clientX: number) => {
    if (pointerStartX.current === null) return;
    const distance = clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(distance) < 36) return;
    didSwipe.current = true;
    if (distance > 0) showPrevious();
    else showNext();
  };

  return (
    <div
      className={styles.deckWrap}
      role="region" aria-label="추천 게임"
      tabIndex={0}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") showPrevious();
        if (event.key === "ArrowRight") showNext();
      }}
    >
      <div
        className={styles.deckStage}
        aria-live="polite"
        onPointerDown={(event) => handlePointerDown(event.clientX)}
        onPointerUp={(event) => handlePointerUp(event.clientX)}
        onPointerCancel={() => { pointerStartX.current = null; }}
      >
        {orderedGames.map(({ game, offset }) => {
          const isActive = offset === 0;
          return (
            <Link
              className={styles.deckCard}
              data-offset={offset}
              draggable={false}
              aria-hidden={!isActive}
              href={`/games/${game.id}`}
              key={game.id}
              tabIndex={isActive ? 0 : -1}
              aria-label={`${game.name} 게임 자세히 보기`}
              onClick={(event) => {
                if (didSwipe.current) {
                  event.preventDefault();
                  didSwipe.current = false;
                  return;
                }
                if (!isActive) {
                  event.preventDefault();
                  setActiveIndex(games.indexOf(game));
                }
              }}
            >
              <div className={styles.cover}>
                <Image src={getGameCoverSrc(game)} alt="" fill sizes="(max-width:600px) 56vw, 320px" draggable={false} />
              </div>
              <div className={styles.caption}>
                <strong>{game.name}</strong>
                <small>{game.duration}분 · {gamePeopleLabel(game)} · {gameTeamLabel(game)}</small>
                <span aria-hidden="true">↗</span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className={styles.deckFooter}>
        <button type="button" onClick={showPrevious} aria-label="이전 추천 게임">‹</button>
        <div aria-label="추천 게임 선택">
          {games.map((game, index) => <button className={index === activeIndex ? styles.deckDotActive : undefined} type="button" onClick={() => setActiveIndex(index)} key={game.id} aria-label={`${game.name} 보기`} aria-current={index === activeIndex ? "true" : undefined} />)}
        </div>
        <button type="button" onClick={showNext} aria-label="다음 추천 게임">›</button>
        <button className={styles.pause} type="button" onClick={() => { setStopped(!stopped); setIsPaused(false); }} aria-label={stopped ? "자동 재생" : "일시 정지"}>{stopped ? "▶" : "Ⅱ"}</button>
      </div>
    </div>
  );
}
