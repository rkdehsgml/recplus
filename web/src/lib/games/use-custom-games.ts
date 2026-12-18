"use client";

/**
 * [사용자 직접 제작 게임 조회 React 훅]
 * - 기기에 저장된 내 게임을 먼저 빠르게 보여주고, 로그인 상태라면 클라우드 DB와 동기화합니다.
 */
import { useEffect, useState } from "react";
import { loadCustomGames } from "./custom-games";
import { syncCustomGamesForCurrentUser } from "./custom-game-store";
import type { GameDefinition } from "./game-types";
import { isSupabaseConfigured } from "../supabase/config";
import { createSupabaseBrowserClient } from "../supabase/client";

export function useCustomGames() {
  const [games, setGames] = useState<GameDefinition[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured()) {
      const localFrame = window.requestAnimationFrame(() => {
        setGames(loadCustomGames());
        setLoaded(true);
      });
      return () => window.cancelAnimationFrame(localFrame);
    }
    const supabase = createSupabaseBrowserClient();

    async function sync() {
      const local = loadCustomGames();
      if (active) setGames(local);
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        if (active) setLoaded(true);
        return;
      }
      const merged = await syncCustomGamesForCurrentUser();
      if (active) {
        setGames(merged);
        setLoaded(true);
      }
    }

    void sync();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        if (active) setGames(loadCustomGames());
        if (active) setLoaded(true);
        return;
      }
      void sync();
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { games, loaded, setGames };
}
