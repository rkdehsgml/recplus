"use client";

/**
 * [관리자 게임 작업실 통합 탭 화면]
 * - 설명·멘트, 전체 설정, 문항 편집, 분류·문항팩, 가이드, 미디어, 공개 전 비교 7개 탭을 전환하며 작업본을 관리합니다.
 */
import { useCallback, useEffect, useState } from "react";
import { editorAccess } from "@/lib/admin/admin-queue";
import { cached, changed, publishWork, resolveWork, storeWork, syncWork, type Content, type Work } from "@/lib/admin/game-studio";
import { editorialFor, readEditorial } from "@/lib/games/editorial";
import { gameFromDatabaseRow, type DatabaseGameRow } from "@/lib/games/game-database";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import QuickEditor from "./quick-editor";
import ContentManager from "./content/content-manager";
import GuideEditor from "./guides/guide-editor";
import Library from "./media/library";
import GameEditor from "./games/game-editor";
import Choices from "./choices";
import GroupEditor from "./group-editor";
import s from "./studio.module.css";
import base from "./page.module.css";

const tabs={copy:"설명·멘트",settings:"전체 설정",items:"문항 편집",groups:"분류·문항팩",guide:"가이드",media:"미디어",compare:"공개 전 비교"};
type Tab=keyof typeof tabs;
function summary(w:Work) {
  const b=w.draft??w.live;
  return {id:w.id,name:b.game.name,archetype:b.game.archetype,revision:0,moderation_status:w.status,
    count:b.items.length,updated_at:w.updated,flagged:w.flagged};
}
const names:Record<string,string> = {
  name:"게임 이름",description:"게임 설명",host_script:"진행 멘트",rule_steps:"진행 순서",archetype:"유형",
  phase:"추천 구간",mode:"진행 방식",energy:"에너지",duration_minutes:"진행 시간",places:"장소",
  people_min:"최소 인원",people_max:"최대 인원",contexts:"추천 상황",preparations:"준비물",
  difficulty:"난이도",origin:"계보",series:"프로그램",prompt:"문항",answer:"정답",hint:"힌트",
  category:"주제",kind:"유형",position:"순서"
};
function display(value:unknown):string {
  return Array.isArray(value) ? value.join(" · ") : String(value??"")||"없음";
}
function compare(before:Content,after:Content) {
  const map=new Map(before.items.map(i=>[i.id,i]));
  const ids=new Set(after.items.map(i=>i.id));
  const added=after.items.filter(i=>!map.has(i.id));
  const removed=before.items.filter(i=>!ids.has(i.id));
  const edited=after.items.filter(i=>map.has(i.id)&&JSON.stringify(i)!==JSON.stringify(map.get(i.id)));
  return <div className={s.diff}>
    <strong>문항 {before.items.length} → {after.items.length}개 · 추가 {added.length} · 변경 및 이동 {edited.length} · 삭제 {removed.length}</strong>
    {Object.keys(after.game).filter(k=>JSON.stringify(before.game[k])!==JSON.stringify(after.game[k])).map(k=>
      <p key={k}><b>{names[k]??k}</b>　{display(before.game[k])} → {display(after.game[k])}</p>)}
    {removed.map(i=><p key={i.id}>삭제 · {i.prompt}</p>)}
    {added.map(i=><p key={i.id}>추가 · {i.prompt}</p>)}
    {edited.map(i=><details key={i.id}><summary>변경 · {i.prompt}</summary>
      {(Object.keys(i) as (keyof typeof i)[]).map(k=>{
        const was=map.get(i.id)?.[k];
        return was!==i[k]&&<p key={k}>{names[k]??k} · {k==="position"?Number(was)+1:display(was)} → {k==="position"?Number(i[k])+1:display(i[k])}</p>;
      })}</details>)}
    {(["groups","guide","links","answers","appearances"] as const).map((k,i)=>JSON.stringify(before[k])!==JSON.stringify(after[k])&&
      <details key={k}><summary>{["분류와 문항팩","가이드","미디어 연결","인정 답안","방송 기록"][i]} 변경</summary>
        {k==="groups"?<div>{[before,after].map((doc,n)=><p key={n}>{n?"변경 후":"변경 전"} · {doc.groups.map(g=>(g.kind==="tag"?"분류 ":"팩 ")+g.name+" ("+g.members.length+"개)").join(", ")||"없음"}</p>)}</div>:<pre>{JSON.stringify(before[k],null,2)} → {JSON.stringify(after[k],null,2)}</pre>}</details>)}
  </div>;
}

type Props={compact?:boolean;initial?:string;onPublished?:()=>Promise<void>};
export default function Studio({compact=false,initial="",onPublished}:Props) {
  const [rows,setRows]=useState<Work[]>([]);
  const [selected,choose]=useState(initial);
  const [tab,setTab]=useState<Tab>(compact?"copy":"items");
  const [owner,setOwner]=useState("");
  const [online,setOnline]=useState(false);
  const [ready,setReady]=useState(false);
  const [message,notify]=useState("");
  const [busy,setBusy]=useState(false);
  const [shell,setShell]=useState(false);
  const refresh=useCallback(()=>syncWork(owner,true),[owner]);
  useEffect(()=>{
    let active=true;
    const db=createSupabaseBrowserClient();
    async function init(){
      const access=await editorAccess();
      if (!active) return;
      if(access.status!=="admin"){notify("온라인에서 관리자 계정으로 로그인한 후 작업실을 열어주세요.");return;}
      const params=new URLSearchParams(location.search);
      const key=params.get("tab")??"";
      if(!compact){
        choose(params.get("game")??"");
        setTab(Object.hasOwn(tabs,key)?key as Tab:location.pathname==="/admin/media"?"media":location.pathname==="/admin/guides"?"guide":"items");
      }
      setOwner(access.userId);
      setOnline(navigator.onLine);
      if ("serviceWorker" in navigator) void navigator.serviceWorker.ready.then(reg=>{
        const channel=new MessageChannel();
        channel.port1.onmessage=e=>{if(active)setShell(e.data===true);};
        reg.active?.postMessage("prepare-studio",[channel.port2]);
      });
    }
    void init().catch(()=>notify("기기 저장소와 로그인 상태를 확인하세요."));
    const {data}=db.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN")setOwner(old=>old===session?.user.id?old:"");
    });
    return ()=>{active=false;data.subscription.unsubscribe();};
  },[compact]);
  useEffect(()=>{
    if(!owner)return;
    let active=true;
    async function read(){
      const list=await cached(owner);
      if(active)setRows(previous=>{
        const known = new Map(previous.map(r=>[r.id,r]));
        return list.map(r=>{
          const old=known.get(r.id);
          return old && old.local===r.local ? {...r,draft:old.draft,live:old.live} : r;
        }).sort((a,b)=>summary(a).name.localeCompare(summary(b).name,"ko"));
      });
    }
    async function load(){
      setOnline(navigator.onLine);
      try{
        await read();
        if(navigator.onLine)await refresh();
        await read();
      } catch(e){if(active)notify(e instanceof Error?e.message:"작업본 동기화 실패");}
      finally{if(active)setReady(true);}
    }
    const update=()=>void read();
    const offline=()=>setOnline(false);
    void load();
    window.addEventListener(changed,update);
    window.addEventListener("online",load);
    window.addEventListener("offline",offline);
    window.addEventListener("recplus:game-synced",load);
    return ()=>{active=false;window.removeEventListener(changed,update);window.removeEventListener("online",load);
      window.removeEventListener("offline",offline);window.removeEventListener("recplus:game-synced",load);};
  },[owner,refresh]);

  const w=rows.find(r=>r.id===selected)??(!selected?rows[0]:undefined);
  if(!owner||!ready||!w)return <p className={s.wait} role="status">{message||(!ready?"기기 작업본을 확인하고 있어요…":"준비된 게임이 없어요. 온라인에서 작업실을 열어주세요.")}</p>;
  const body=w.draft??w.live;
  const current=summary(w);
  const games=rows.map(summary);
  const pending=rows.filter(r=>r.pending).length;
  const conflict=!!w.conflict||w.stale;
  const commit=(value:Content)=>storeWork(w,value);
  function navigate(id:string,next=tab){
    choose(id);setTab(next);notify("");
    history.replaceState(null,"",location.pathname+"?game="+encodeURIComponent(id)+"&tab="+next);
  }
  async function run(action:()=>Promise<void>,success:string){
    setBusy(true);notify("");
    try{await action();notify(success);}catch(e){notify(e instanceof Error?e.message:"처리 결과를 확인해 주세요.");}
    finally{setBusy(false);}
  }
  function publish(row:Work){
    if(!confirm("“"+current.name+"” 작업본 전체를 공개할까요? 저장 버튼을 누르지 않은 입력은 제외됩니다. 기존 원본은 자동 백업됩니다."))return;
    void run(async()=>{await publishWork(row);await onPublished?.();},"공개 완료 · 원본을 백업했어요.");
  }
  const other=w.conflict?.draft??w.conflict?.live??w.live;
  const mapped=tab==="guide" ? gameFromDatabaseRow({...body.game,game_items:[],game_appearances:body.appearances} as unknown as DatabaseGameRow):null;
  const status=conflict?"변경 충돌":w.pending?"기기 저장 · 전송 대기":w.version?"서버 작업본 저장됨":w.status==="published"?"공개본과 동일":"비공개 원본";
  return <div className={compact?s.inline:s.studio}>
    <div className={s.head}>
      {!compact&&<div className={s.row}>
        <h1>게임 작업실</h1>
        <Choices searchable label="작업할 게임" value={w.id} change={id=>navigate(id)}
          options={rows.map(r=>({value:r.id,label:summary(r).name+(r.pending?" · 대기":r.version?" · 작업본":"")}))}/>
        <small>{!online?"오프라인":shell?"오프라인 편집 준비됨":"온라인"} · 기기 {rows.length}개 · 전송 대기 {pending}개</small>
      </div>}
      <div className={s.row}>
        <strong>{current.name}</strong>
        <span className={s.badge} role="status">{status}</span>
        <span>{w.live.items.length} → {body.items.length}문항</span>
        <button disabled={busy||!online} onClick={()=>void run(refresh,"서버와 작업본을 확인했어요.")}>동기화</button>
        {compact?<a href={"/admin/content?game="+encodeURIComponent(w.id)+"&tab=compare"}>비교·공개 →</a>:
          <button className={s.accent} disabled={busy||!online||w.pending||conflict||(!w.version&&w.status==="published")} onClick={()=>publish(w)}>공개하기</button>}
      </div>
      <small>저장하면 작업본만 동기화됩니다. 공개하기를 눌러야 서비스에 반영됩니다.</small>
      {message&&<p role="status">{message}</p>}
      {!compact&&<div className={s.row}>{(Object.keys(tabs) as Tab[]).map(key=>
        <button key={key} aria-pressed={tab===key} onClick={()=>navigate(w.id,key)}>{tabs[key]}</button>)}</div>}
    </div>
    {conflict?<section className={s.groups}>
      <h2>서버와 기기 변경 사항을 확인하세요</h2>
      <p>왼쪽은 현재 서버 내용, 오른쪽은 보관된 작업본입니다. 선택한 쪽의 전체 내용으로 작업본을 맞춥니다.</p>
      {compare(other,body)}
      <div className={s.row}>{[false,true].map(mine=><button key={String(mine)} disabled={busy||!online} onClick={()=>{
        if(confirm("선택하지 않은 변경 사항을 버릴까요?"))void run(()=>resolveWork(w,mine),"작업본을 맞췄어요.");
      }}>{mine?"내 작업본 유지":"서버 내용 사용"}</button>)}</div>
    </section>:<div key={w.id}>
      {tab==="copy"&&<div className={compact?"":base.page}><QuickEditor key={w.local} owner={owner}
        game={{...body.game,updated_at:w.local,moderation_status:w.status,itemCount:body.items.length}}
        commit={fields=>commit({...body,game:{...body.game,...fields}})}/></div>}
      {tab==="items"&&<ContentManager body={body} owner={owner} game={current} items={body.items} games={games}
        commit={commit} select={id=>navigate(id)} refresh={refresh} hasMetadata/>}
      {tab==="groups"&&<GroupEditor body={body} commit={commit}/>}
      {tab==="settings"&&<GameEditor mode="edit" gameId={w.id} working={body.game} commit={game=>commit({...body,game})}/>}
      {tab==="guide"&&mapped&&<GuideEditor game={current} games={games} unavailable={false}
        initial={readEditorial(body.guide?.body)??editorialFor(mapped)} commit={value=>commit({...body,guide:{body:value}})}/>}
      {tab==="media"&&(online?<Library game={w.id} games={games} items={body.items} links={body.links} commit={links=>commit({...body,links})}/>:<p>미디어 파일 작업은 연결 후 이용하세요.</p>)}
      {tab==="compare"&&<section className={s.groups}><h2>원본과 작업본 비교</h2>
        <p>현재 {w.status==="published"?"공개 중":"비공개"} · 공개하면 작업본의 모든 문항이 제공됩니다.</p>
        {compare(w.live,body)}</section>}
    </div>}
  </div>;
}
