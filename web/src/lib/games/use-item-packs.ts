"use client";

/**
 * [사용자별 추가 문항팩 조회 React 훅]
 * - 특정 공식 게임에 사용자가 직접 덧붙인 추가 문제 목록을 로컬·클라우드에서 불러옵니다.
 */
import { useEffect, useState } from "react";
import { syncItemPacksForCurrentUser } from "./item-pack-store";
import { loadItemPacks, type ItemPacksByGame } from "./item-packs";
import { isSupabaseConfigured } from "../supabase/config";
import { createSupabaseBrowserClient } from "../supabase/client";

export function useItemPacks() {
  const [loaded,setLoaded] = useState(false);
  const [packs, setPacks] = useState<ItemPacksByGame>({});

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured()) {
      const localFrame = window.requestAnimationFrame(() => {
        setPacks(loadItemPacks());
        setLoaded(true);
      });
      return () => window.cancelAnimationFrame(localFrame);
    }
    const supabase = createSupabaseBrowserClient();

    async function sync() {
      const local = loadItemPacks();
      if (active) setPacks(local);
      const merged = await syncItemPacksForCurrentUser().catch(()=>local);
      if(active) setLoaded(true);
      if (active) setPacks(merged);
    }

    void sync();
    const { data: listener } = supabase.auth.onAuthStateChange(() => void sync());
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { packs, setPacks, loaded };
}
