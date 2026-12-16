"use client";

import { useEffect, useState } from "react";
import { loadPublishedGames } from "./game-database";
import type { GameDefinition } from "./game-types";
import { isSupabaseConfigured } from "./supabase/config";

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
