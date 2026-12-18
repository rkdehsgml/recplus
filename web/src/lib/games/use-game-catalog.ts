"use client";

/**
 * [공식 게임 카탈로그 조회 React 훅]
 * - Supabase 환경변수가 설정되어 있으면 DB의 공개(`published`) 게임을 불러오고,
 *   설정되지 않은 로컬 연습 환경에서는 정적 시드 데이터(`@/data/games`)를 불러옵니다.
 */
import { useEffect, useState } from "react";
import { loadPublishedGames } from "./game-database";
import type { GameDefinition } from "./game-types";
import { isSupabaseConfigured } from "../supabase/config";

const empty: GameDefinition[] = [];

// A configured catalog must never replace an empty or failed response with hidden seed games.
export function useGameCatalog() {
  const [catalog, setCatalog] = useState<GameDefinition[] | null>();
  useEffect(() => {
    let active = true;
    const request = isSupabaseConfigured()
      ? loadPublishedGames()
      : import("@/data/games").then(module => module.games);
    void request.then(games => { if (active) setCatalog(games); })
      .catch(() => { if (active) setCatalog(null); });
    return () => { active = false; };
  }, []);

  return {
    loaded: catalog !== undefined,
    failed: catalog === null,
    games: catalog ?? empty,
    isDatabaseCatalog: isSupabaseConfigured() && Array.isArray(catalog),
  };
}
