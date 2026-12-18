/**
 * [관리자 게임 작업실(Draft Studio) 동기화 엔진]
 * - 공식 게임의 '현재 서비스 공개본'과 관리자가 편집 중인 '작업본(draft)'을 분리해 관리합니다.
 * - 브라우저 IndexedDB에 먼저 저장해 오프라인 편집을 보장하고, 온라인 시 서버 작업본과 동기화한 뒤
 *   관리자가 '공개하기'를 눌렀을 때만 실제 서비스 카탈로그에 반영합니다.
 */
import type { Item } from "../games/content-items";
import type { Editorial } from "../games/editorial";
import type { Stage } from "@/components/media/item-media";
import { createSupabaseBrowserClient } from "../supabase/client";
import { getAdminAccess } from "./admin-access";

export type Group = { id:string; name:string; kind:"tag"|"pack"; members:string[] };
export type Binding = { asset_id:string; item_id:string; stage:Stage; position:number; start_ms:number; clip_ms:number|null };
export type Content = {
  game: { id:string; name:string; description:string; rule_steps:string[]; host_script:string; archetype:string } & Record<string,unknown>;
  items:Item[];
  groups:Group[];
  guide:{body:Editorial}|null;
  links:Binding[];
  answers:{item_id:string;alias:string}[];
  appearances:unknown[];
};
export type RecordState = {
  id:string; live:Content; draft:Content|null; status:string; updated:string; flagged:boolean;
  version:string|null; base:string; stale:boolean;
};
export type Work = RecordState & {
  owner:string; local:string; pending:boolean; conflict?:RecordState;
};
export const changed = "recplus:studio-change";
const signal = () => window.dispatchEvent(new Event(changed));
const staleMessage = "다른 창에서 작업본을 수정했어요. 새로고침 후 다시 확인하세요.";

function database() {
  return new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open("recplus-studio-v1",1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("work",{keyPath:["owner","id"]}).createIndex("owner","owner");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
}
export async function cached(owner:string):Promise<Work[]> {
  const db = await database();
  return new Promise((resolve,reject) => {
    const req = db.transaction("work").objectStore("work").index("owner").getAll(owner);
    db.close();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Compare and write in the same transaction so a stale tab cannot replace newer local work.
async function mutate(owner:string,id:string,change:(old?:Work)=>Work|undefined) {
  const db = await database();
  return new Promise<void>((resolve,reject) => {
    const tx = db.transaction("work","readwrite");
    db.close();
    const store = tx.objectStore("work");
    const read = store.get([owner,id]);
    read.onsuccess = () => {
      try {
        const next = change(read.result);
        if (next) store.put(next);
        else store.delete([owner,id]);
      } catch (error) { reject(error);tx.abort(); }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

function normalize(body:Content):Content {
  return {...body,items:body.items.map((i,position) => ({
    id:i.id,position,kind:i.kind,prompt:i.prompt,answer:i.answer??"",hint:i.hint??"",
    category:i.category??"",difficulty:i.difficulty??"",
  }))};
}
function hydrate(row:RecordState,owner:string,local = crypto.randomUUID() as string):Work {
  return {...row,owner,local,pending:false,live:normalize(row.live),draft:row.draft && normalize(row.draft)};
}
const content = (row:Work) => row.draft ?? row.live;
export async function storeWork(row:Work,body:Content) {
  await mutate(row.owner,row.id,old => {
    if (!old || old.local !== row.local || old.conflict || old.stale) throw Error(staleMessage);
    return {...old,local:crypto.randomUUID(),draft:normalize(body),pending:true};
  });
  signal();
  void syncWork(row.owner).catch(() => { /* retained locally, retry on focus */ });
}

async function remote(owner:string,id?:string):Promise<RecordState[]> {
  const {data,error} = await createSupabaseBrowserClient().rpc("studio_catalog",{p_owner:owner,p_game:id??null});
  if (error || !Array.isArray(data)) throw Error("작업본을 불러오지 못했어요. DB 업데이트와 연결을 확인하세요.");
  return data;
}

async function flush(owner:string) {
  const queue = (await cached(owner)).filter(w=>w.pending && !w.conflict && !w.stale);
  if (!queue.length) return;
  const access = await getAdminAccess();
  if (access.status!=="admin" || access.userId!==owner) throw Error("작성한 관리자 계정으로 다시 로그인하세요.");
  for (const row of queue) {
    const {data,error} = await createSupabaseBrowserClient().rpc("studio_save",{
      p_owner:owner,p_game:row.id,p_base:row.base,p_version:row.version,p_body:row.draft,
    }).abortSignal(AbortSignal.timeout(15000));
    if (error) {
      if (error.message!=="draft_conflict") throw Error("기기에 저장했어요. 연결 후 작업본 전송을 다시 시도합니다.");
      const [other] = await remote(owner,row.id);
      if (!other) continue; // Keep this pending until the game is restored.
      await mutate(owner,row.id,old => old && {...old,conflict:other});
    } else {
      await mutate(owner,row.id,old => old && {...old,version:data,pending:old.local!==row.local});
    }
    signal();
  }
}

let chain = Promise.resolve();
function serial(owner:string,run:()=>Promise<void>) {
  const task = chain.then(async () => { if (navigator.locks) await navigator.locks.request("studio:"+owner,run); else await run(); });
  chain = task.catch(()=>{});
  return task;
}

export function syncWork(owner = localStorage.getItem("recplus:editor-owner"),refresh=false) {
  if (!navigator.onLine || !owner) return Promise.resolve();
  return serial(owner,async()=>{
    await flush(owner);
    if (!refresh) return;
    const server = await remote(owner);
    const ids = new Set(server.map(row=>row.id));
    const previous = await cached(owner);
    await Promise.all(server.map(row=>mutate(owner,row.id,old=>{
      if (old?.pending) return old;
      const same = old && old.version===row.version && old.base===row.base;
      return hydrate(row,owner,same ? old.local : undefined);
    })));
    for (const old of previous) if (!ids.has(old.id)) {
      await mutate(owner,old.id,value=>value?.pending ? value : undefined);
    }
    signal();
  });
}

export function resolveWork(row:Work,mine:boolean) {
  return serial(row.owner,async()=>{
    const [latest] = await remote(row.owner,row.id);
    const other = row.conflict ?? row;
    if (!latest || latest.base!==other.base || latest.version!==other.version) throw Error(staleMessage);
    await mutate(row.owner,row.id,old=>{
      if (old?.local!==row.local) throw Error(staleMessage);
      const next = hydrate(latest,row.owner);
      if (!mine && !latest.stale) return next;
      return {...next,draft:mine ? content(old) : next.live,stale:false,pending:true};
    });
    signal();
    await flush(row.owner);
  });
}

export function publishWork(row:Work) {
  return serial(row.owner,async()=>{
    const current = (await cached(row.owner)).find(w=>w.id===row.id);
    if (!current || current.local!==row.local || current.pending || current.conflict || current.stale) throw Error(staleMessage);
    const {error} = await createSupabaseBrowserClient().rpc("studio_publish",{
      p_owner:row.owner,p_game:row.id,p_base:row.base,p_version:row.version,p_updated:row.updated,
    });
    if (error) throw Error(error.message==="draft_conflict" ? staleMessage : "공개 결과를 확인할 수 없어요. 새로고침 후 작업본과 공개본을 확인하세요.");
    const [latest] = await remote(row.owner,row.id);
    if (!latest) throw Error(staleMessage);
    await mutate(row.owner,row.id,old=>old?.local===row.local ? hydrate(latest,row.owner) : old);
    signal();
  });
}
