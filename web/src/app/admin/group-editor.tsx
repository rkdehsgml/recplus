"use client";
import {useState} from "react";
import type { Content, Group } from "@/lib/admin/game-studio";
import s from "./studio.module.css";

export default function GroupEditor({body,commit}:{body:Content;commit:(value:Content)=>Promise<void>}) {
  const [kind,setKind]=useState<Group["kind"]>("tag");
  const [selected,select]=useState("");
  const [query,search]=useState("");
  const [name,rename]=useState("");
  const [newName,create]=useState("");
  const [only,filter]=useState(false);
  const [error,message]=useState("");
  const [busy,setBusy]=useState(false);
  const list=body.groups.filter(g=>g.kind===kind);
  const current=list.find(g=>g.id===selected)??list[0];
  const members=new Set(current?.members);
  const label=kind==="pack"?"문항팩":"분류";
  const items=body.items.filter(i=>(!only||members.has(i.id)) &&
    [i.prompt,i.answer,i.category,i.difficulty].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  async function save(groups:Group[]) {
    setBusy(true);
    try {
      message("");
      await commit({...body,groups});
      return true;
    } catch(e) { message(e instanceof Error?e.message:"저장 실패");return false; }
    finally {setBusy(false);}
  }
  function replace(patch:Partial<Group>) {
    return save(body.groups.map(g=>g.id===current.id?{...g,...patch}:g));
  }
  async function submit(add:boolean) {
    const value=(add?newName:name).trim();
    if (!value || list.some(g=>g.name===value)) return message("비어 있거나 중복된 이름이에요.");
    if (!add) { if (await replace({name:value})) rename("");return; }
    const id=crypto.randomUUID();
    if (await save([...body.groups,{id,name:value,kind,members:[]}])) {
      select(id);create("");rename("");filter(false);search("");
    }
  }
  function assign(ids:string[],include:boolean) {
    const next=new Set(members);
    for (const id of ids) {if (include) next.add(id);else next.delete(id);}
    void replace({members:[...next]});
  }
  return <fieldset className={s.groups} disabled={busy}>
    <div className={s.row}>{(["tag","pack"] as const).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>{
      setKind(k);select("");search("");filter(false);rename("");create("");message("");
    }}>{k==="tag"?"게임별 분류":"문항팩"} · {body.groups.filter(g=>g.kind===k).length}</button>)}</div>
    <p>{kind==="pack"?"한 문항을 여러 팩에 담을 수 있어요. 현재 팩은 관리용이며 공개하면 모든 문항이 무료로 제공됩니다.":"이 게임에서 사용할 분류를 만들어 기존 문항에 붙이세요. 한 문항에 여러 분류를 붙일 수 있어요."}</p>
    <form className={s.row} onSubmit={e=>{e.preventDefault();void submit(true);}}>
      <input aria-label={"새 "+label} placeholder={kind==="pack"?"예) 어린이 행사 팩":"예) 사물, 인물, 장소"} maxLength={60} value={newName} onChange={e=>create(e.target.value)}/>
      <button className={s.accent}>＋ {label} 만들기</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <div className={s.row}>{list.map(g=><button key={g.id} aria-pressed={current?.id===g.id} onClick={()=>{select(g.id);rename("");filter(false);}}>{g.name} · {g.members.length}</button>)}</div>
    {current&&<>
      <form className={s.row} onSubmit={e=>{e.preventDefault();void submit(false);}}>
        <input aria-label="변경할 이름" value={name} maxLength={60} placeholder={current.name} onChange={e=>rename(e.target.value)}/>
        <button disabled={!name.trim()}>이름 변경</button>
        <button type="button" onClick={()=>{if(confirm(current.name+" 연결만 삭제하고 문항은 유지할까요?")) void save(body.groups.filter(g=>g.id!==current.id));}}>{label} 삭제</button>
      </form>
      <div className={s.row}>
        <input type="search" aria-label="분류할 문항 검색" placeholder="문항 · 정답 · 주제 검색" value={query} onChange={e=>search(e.target.value)}/>
        <button aria-pressed={only} onClick={()=>filter(!only)}>포함된 문항만</button>
        <button disabled={!items.length} onClick={()=>assign(items.map(i=>i.id),true)}>검색 결과 {items.length}개 추가</button>
        <button disabled={!items.some(i=>members.has(i.id))} onClick={()=>assign(items.map(i=>i.id),false)}>검색 결과 제외</button>
      </div>
      <strong>{current.name} · {members.size}개 포함</strong>
      <div className={s.questions}>{items.map(i=><button key={i.id} aria-pressed={members.has(i.id)} onClick={()=>assign([i.id],!members.has(i.id))}>
        <b>{members.has(i.id)?"✓":"＋"}</b><span>{i.prompt}<small>{body.groups.filter(g=>g.members.includes(i.id)).map(g=>g.name).join(" · ")}</small></span>
      </button>)}</div>
    </>}
  </fieldset>;
}
