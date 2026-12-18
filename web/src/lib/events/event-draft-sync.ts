/**
 * [작성 중인 임시 행사(Draft) 기기 간 동기화]
 * - `/create`에서 아직 확정·저장하지 않은 행사 조건과 담아둔 게임을 로컬에 먼저 기록하고,
 *   로그인 계정이 있으면 다른 기기(PC ↔ 모바일)와 버전을 대조해 동기화하거나 충돌 선택을 안내합니다.
 */
import type { EventDraft } from "@/components/layout/event-draft";
import { places } from "../games/game-types";
import { createSupabaseBrowserClient } from "../supabase/client";

type Snapshot = { version: string | null; draft: EventDraft | null };
type Local = Snapshot & { mutation: string | null };
export type DraftStatus = "local" | "checking" | "pending" | "offline" | "retry" | "synced" | "conflict";
export type DraftView = {
  draft: EventDraft | null;
  failed: boolean;
  status: DraftStatus;
  conflict: Snapshot | null;
  externalRevision: number;
};

function valid(value: EventDraft | null) {
  return value === null || (typeof value?.id === "string" && Array.isArray(value.slots)
    && value.slots.every(slot => typeof slot?.id === "string" && typeof slot.name === "string"
      && (!slot.selectedItemIds || Array.isArray(slot.selectedItemIds)))
    && (!value.form || (places.some(place => place === value.form?.place) && Array.isArray(value.form.teamNames)))
    && (!value.plan || (places.includes(value.plan.input?.place) && typeof value.plan.name === "string"
      && (!value.plan.input.teams || Array.isArray(value.plan.input.teams)))));
}

function mutationId() {
  // Also works when testing offline over a local HTTP network.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0"))
    .join("").replace(/^(........)(....)(....)(....)/, "$1-$2-$3-$4-");
}

export function openDraftSession(user: string, publish: (view: DraftView) => void) {
  const cloud = user !== "guest";
  const legacy = "recplus.event-draft.v1." + user;
  const key = cloud ? "recplus.event-draft.v2." + user : legacy;
  const empty: Local = { version: null, mutation: null, draft: null };
  let failed = false;
  let closed = false;
  let running = false;
  let externalRevision = 0;
  let conflict: Snapshot | null = null;
  let timer: number | undefined;
  let local = read();

  function read(): Local {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "null");
      if (cloud && value && valid(value.draft)) return value;
      const draft = cloud ? JSON.parse(localStorage.getItem(legacy) ?? "null") : value;
      if (draft && valid(draft)) return { ...empty, draft, mutation: cloud ? mutationId() : null };
    } catch {
      failed = true;
    }
    return empty;
  }

  function store(next: Local) {
    local = next;
    try {
      if (cloud) {
        localStorage.setItem(key, JSON.stringify(next));
        localStorage.removeItem(legacy);
      } else if (next.draft) localStorage.setItem(key, JSON.stringify(next.draft));
      else localStorage.removeItem(key);
      failed = false;
    } catch {
      failed = true;
    }
  }

  function show(status: DraftStatus) {
    if (!closed) publish({ draft: local.draft, status, failed, conflict, externalRevision });
  }

  function schedule(delay = 0) {
    if (!cloud || closed || conflict) return;
    window.clearTimeout(timer);
    if (!navigator.onLine) return show("offline");
    timer = window.setTimeout(sync, delay);
  }

  function update(draft: EventDraft | null) {
    if (closed) return;
    store({ ...local, draft, mutation: cloud ? mutationId() : null });
    show(!cloud ? "local" : conflict ? "conflict" : "pending");
    schedule(450);
  }

  function accept(remote: Snapshot) {
    if (remote.version !== local.version || local.mutation) {
      externalRevision++;
      store({ ...remote, mutation: null });
    }
    conflict = null;
    show("synced");
  }

  async function sync() {
    if (closed || running || conflict || !navigator.onLine) return;
    running = true;
    const sent = local;
    try {
      const { data, error } = await createSupabaseBrowserClient().rpc("sync_event_draft", {
        p_owner: user, p_base: sent.version, p_mutation: sent.mutation,
        p_body: sent.mutation ? sent.draft : null,
      }).abortSignal(AbortSignal.timeout(12000));
      if (closed) return;
      if (error || !data || !(data.version === null || typeof data.version === "string") || !valid(data.draft)) {
        throw new Error("Draft synchronization failed");
      }
      const remote: Snapshot = data;
      // A newer edit may have been saved while this request was in flight.
      if (local !== sent) {
        if (sent.mutation && remote.version === sent.mutation && local.mutation && local.version === sent.version) {
          store({ ...local, version: remote.version });
        }
        schedule(150);
      } else if (!sent.mutation) {
        accept(remote);
      } else if (remote.version === sent.mutation) {
        store({ ...sent, version: remote.version, mutation: null });
        show("synced");
      } else if (!remote.draft && !sent.draft) {
        accept(remote);
      } else {
        conflict = remote;
        show("conflict");
      }
    } catch {
      show(navigator.onLine ? "retry" : "offline");
      schedule(12000);
    } finally {
      running = false;
    }
  }

  function resolve(keepLocal: boolean) {
    if (!conflict || closed) return;
    if (!keepLocal) return accept(conflict);
    local = { ...local, version: conflict.version };
    conflict = null;
    update(local.draft);
  }

  function refresh(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    const next = read();
    if (cloud && next.version === local.version && next.mutation === local.mutation) return;
    if (!cloud || next.mutation !== null || local.mutation === null) externalRevision++;
    local = next;
    conflict = null;
    show(!cloud ? "local" : local.mutation ? "pending" : "checking");
    schedule(500);
  }

  const wake = () => schedule();
  const poll = () => { if (!document.hidden) wake(); };
  const interval = cloud ? window.setInterval(poll, 30000) : undefined;
  window.addEventListener("storage", refresh);
  if (cloud) {
    if (local.mutation) store(local);
    window.addEventListener("online", wake);
    window.addEventListener("offline", wake);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", poll);
  }
  show(!cloud ? "local" : local.mutation ? "pending" : "checking");
  schedule();
  return { update, resolve, retry: wake, close() {
    closed = true;
    window.clearTimeout(timer);
    window.clearInterval(interval);
    window.removeEventListener("storage", refresh);
    window.removeEventListener("online", wake);
    window.removeEventListener("offline", wake);
    window.removeEventListener("focus", wake);
    document.removeEventListener("visibilitychange", poll);
  } };
}
