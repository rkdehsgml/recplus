/**
 * [관리자 오프라인 게임 편집 대기열]
 * - 오프라인 상태에서 관리자가 수정한 내역을 브라우저 저장소에 임시 보관하고,
 *   네트워크가 복구되면 서버로 자동 재전송합니다.
 */
import { getAdminAccess, type AdminAccess } from "./admin-access";
import { createSupabaseBrowserClient } from "../supabase/client";

const marker = "recplus:editor-owner";
export const queueChanged = "recplus:queue-changed";
export type Registration = {
  p_actor: string;
  p_game: { id: string; name: string } & Record<string, unknown>;
  p_items: Record<string, unknown>[];
  p_publish: boolean;
};
type Entry = { request: Registration; failure?: string };

export async function editorAccess(): Promise<AdminAccess> {
  if (navigator.onLine) {
    const access = await getAdminAccess();
    if (access.status === "admin") localStorage.setItem(marker, access.userId);
    else localStorage.removeItem(marker);
    return access;
  }
  const { data } = await createSupabaseBrowserClient().auth.getSession();
  const userId = data.session?.user.id;
  return userId && userId === localStorage.getItem(marker) ? { status: "admin", userId } : { status: "signed-out" };
}

function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("recplus-admin", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("registrations", { keyPath: "request.p_game.id" })
        .createIndex("owner", "request.p_actor");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("registrations", mode);
      db.close();
      tx.onabort = () => reject(tx.error);
      const result = run(tx.objectStore("registrations"));
      tx.oncomplete = () => {
        resolve(result.result);
        if (mode === "readwrite") window.dispatchEvent(new Event(queueChanged));
      };
    };
  });
}

export function pendingGames(owner: string): Promise<Entry[]> {
  return transaction("readonly", store => store.index("owner").getAll(owner));
}

export async function enqueueGame(request: Registration) {
  await transaction("readwrite", store => store.add({ request }));
}

let running: Promise<void> | undefined;

export function synchronizeGames(retryId?: string): Promise<void> {
  if (running) return running.then(() => synchronizeGames(retryId));
  running = flush(retryId).finally(() => { running = undefined; });
  return running;
}

async function flush(retryId?: string) {
  const owner = localStorage.getItem(marker);
  if (!owner || !navigator.onLine) return;
  const entries = await pendingGames(owner);
  if (!entries.length) return;
  const access = await getAdminAccess();
  if (access.status !== "admin" || access.userId !== owner) return;
  const db = createSupabaseBrowserClient();
  for (const { request, failure } of entries) {
    const id = request.p_game.id;
    if (retryId ? id !== retryId : failure) continue;
    if (!navigator.onLine || localStorage.getItem(marker) !== owner) return;
    const { data, error, status } = await db.rpc("create_official_game_once", {...request,p_publish:false})
      .abortSignal(AbortSignal.timeout(20000));
    if (!error && data === id) {
      await transaction("readwrite", store => store.delete(id));
      window.dispatchEvent(new Event("recplus:game-synced"));
    } else if (status >= 400 && status < 500 && status !== 429 && status !== 401) {
      const failure = error?.message === "creation_conflict" ? "기존 등록과 충돌" :
        error?.code === "PGRST202" ? "관리자 DB 업데이트 필요" : "입력값 또는 권한 확인 필요";
      await transaction("readwrite", store => store.put({ request, failure }));
    }
  }
}
