"use client";

/**
 * [작성 중인 임시 행사(Event Draft) 전역 Context Provider]
 * - 사용자가 게임 목록(`/games`)을 둘러보며 '＋ 담기'를 누르거나 `/create`에서 입력 중인 조건을
 *   페이지 이동 후에도 유지하고 클라우드와 동기화합니다.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { RecommendationInput, RecommendedGame } from "@/engine/recommend";
import { openDraftSession, type DraftView } from "@/lib/events/event-draft-sync";
import type { GameDefinition, PlayMode } from "@/lib/games/game-types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type Conditions = {
  step: number;
  place: string;
  peopleInput: string;
  mode: PlayMode;
  teamCountInput: string;
  teamNames: string[];
  time: number;
};

type Slot = Pick<GameDefinition, "id" | "name"> &
  Partial<Pick<RecommendedGame, "allocatedDuration" | "reason" | "playMode" | "selectedItemIds">>;

export type EventDraft = {
  id: string;
  form?: Conditions;
  slots: Slot[];
  plan?: { input: RecommendationInput; name: string; date: string };
  editingConditions?: boolean;
};

export function slotFor({ id, name, allocatedDuration, reason, playMode, selectedItemIds }: RecommendedGame): Slot {
  return { id, name, allocatedDuration, reason, playMode, selectedItemIds };
}

export function resumePath(draft: EventDraft | null) {
  return draft?.plan && !draft.editingConditions ? "/create/result?draft=" + encodeURIComponent(draft.id) : "/create";
}

type Session = ReturnType<typeof openDraftSession>;
type Store = DraftView & Pick<Session, "update" | "resolve" | "retry"> & { owner: string };
const Context = createContext<Store | null>(null);
const labels = {
  local: "이 브라우저에 임시저장됨",
  checking: "계정 임시 행사 확인 중",
  pending: "계정에 저장 중…",
  offline: "오프라인 · 연결 후 동기화",
  retry: "동기화 대기 중",
  synced: "계정에 임시저장됨",
  conflict: "다른 기기의 변경 확인 필요",
};

function describe(draft: EventDraft | null) {
  if (!draft) return "임시 행사 없음";
  return [draft.plan?.name || "작성 중", draft.form?.peopleInput && draft.form.peopleInput + "명",
    "게임 " + draft.slots.length + "개", draft.slots.slice(0, 3).map(slot => slot.name).join(", ")].filter(Boolean).join(" · ");
}

export function EventDraftProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Store>({
    owner: "", externalRevision: 0, draft: null, failed: false, status: "local", conflict: null,
    update() {}, resolve() {}, retry() {},
  });
  useEffect(() => {
    let current = "";
    let session: Session | undefined;
    function select(owner = "guest") {
      if (current === owner) return;
      current = owner;
      session?.close();
      session = openDraftSession(owner, view => {
        setState(previous => ({ ...previous, ...view, owner }));
      });
      const { update, resolve, retry } = session;
      setState(previous => ({ ...previous, update, resolve, retry }));
    }
    if (!isSupabaseConfigured()) {
      select();
      return () => session?.close();
    }
    const { data } = createSupabaseBrowserClient().auth.onAuthStateChange((_, session) => select(session?.user.id));
    return () => {
      data.subscription.unsubscribe();
      session?.close();
    };
  }, []);

  return <Context.Provider value={state}>
    {children}
    {state.conflict && <aside className="draftConflict" role="alert">
      <strong>다른 기기에서도 임시 행사를 변경했어요</strong>
      <p>유지할 버전을 선택하면 다른 버전을 덮어씁니다.</p>
      <button onClick={() => state.resolve(true)}>이 기기 유지 · {describe(state.draft)}</button>
      <button onClick={() => state.resolve(false)}>계정 버전 사용 · {describe(state.conflict.draft)}</button>
    </aside>}
    {state.status === "retry" && <button className="draftRetry" onClick={state.retry}>임시 행사 동기화 재시도</button>}
  </Context.Provider>;
}

export function useEventDraft() {
  const store = useContext(Context)!;
  function current(): EventDraft {
    return store.draft ?? { id: crypto.getRandomValues(new Uint32Array(4)).join("-"), slots: [] };
  }
  function add(game: GameDefinition, selection?: string[] | null) {
    const draft = current();
    const previous = draft.slots.find(slot => slot.id === game.id);
    const slot = { ...previous, id: game.id, name: game.name,
      selectedItemIds: selection === undefined ? previous?.selectedItemIds : selection ?? undefined };
    const slots = previous ? draft.slots.map(item => item.id === game.id ? slot : item) : [...draft.slots, slot];
    const next = { ...draft, slots };
    store.update(next);
    return next;
  }
  function remove(id: string) {
    const draft = current();
    const slots = draft.slots.filter(slot => slot.id !== id);
    store.update(slots.length || draft.form || draft.plan ? { ...draft, slots } : null);
  }
  return { ...store, current, add, remove, statusLabel: store.failed ? "기기 저장 실패" : labels[store.status] };
}
