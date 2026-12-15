"use client";

import Link from "next/link";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

export type CopyFields = { name: string; description: string; host_script: string; rule_steps: string[] };
type Props = {
  game: CopyFields & { id: string; updated_at: string; moderation_status: string; itemCount: number };
  owner: string;
  reload: () => Promise<void>;
};

export default function QuickEditor({ game, owner, reload }: Props) {
  const key = "recplus:copy:" + owner + ":" + game.id;
  const original: CopyFields = { name: game.name, description: game.description, host_script: game.host_script, rule_steps: game.rule_steps };
  const [saved] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") as { stamp: string; fields: CopyFields } | null;
    } catch { return null; }
  });
  const [fields, setFields] = useState(saved?.fields ?? original);
  const [conflict, setConflict] = useState(Boolean(saved && saved.stamp !== game.updated_at));
  const [status, setStatus] = useState(saved ? "기기 초안을 불러왔어요." : "");
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(fields) !== JSON.stringify(original);
  const id = encodeURIComponent(game.id);
  function change(patch: Partial<CopyFields>) {
    const next = { ...fields, ...patch };
    setFields(next);
    try {
      localStorage.setItem(key, JSON.stringify({ stamp: game.updated_at, fields: next }));
      setStatus("기기 초안 저장됨");
    } catch { setStatus("기기에 초안을 저장하지 못했어요."); }
  }
  function reset() {
    if (!confirm("이 기기의 초안을 지우고 서버 내용으로 돌아갈까요?")) return;
    localStorage.removeItem(key);
    setFields(original);
    setConflict(false);
    setStatus("");
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || conflict || !dirty) return;
    const payload = {
      name: fields.name.trim(), description: fields.description.trim(), host_script: fields.host_script.trim(),
      rule_steps: fields.rule_steps.map(step => step.trim()),
    };
    if (payload.name.length < 2 || payload.description.length < 8 || !payload.host_script ||
        payload.rule_steps.length < 3 || payload.rule_steps.some(step => !step)) {
      return setStatus("이름 2자, 설명 8자, 첫 멘트와 진행 순서 3단계 이상을 입력하세요.");
    }
    if (!navigator.onLine) {
      try {
        localStorage.setItem(key, JSON.stringify({stamp:game.updated_at,fields}));
        setStatus("기기 초안 저장됨 · 연결 후 저장 버튼을 다시 눌러주세요.");
      } catch { setStatus("기기 저장 실패 · 이 화면을 닫지 말고 연결 후 저장하세요."); }
      return;
    }
    setBusy(true);
    try {
      const db = createSupabaseBrowserClient();
      const { data } = await db.auth.getUser();
      if (data.user?.id !== owner) return setStatus("작성한 관리자 계정으로 로그인하세요.");
      const { error } = await db.from("games").update(payload)
        .eq("source", "official").eq("id", game.id).eq("updated_at", game.updated_at)
        .is("trashed_at", null).select("id").single();
      if (error) return setStatus(error.code === "PGRST116" ? "서버 내용이 변경됐어요. 목록을 새로고침해 비교하세요." : "저장 실패 · 연결과 권한을 확인하세요.");
      localStorage.removeItem(key);
      setStatus("서버 저장 완료");
      await reload();
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className={styles.editor}>
    <div className={styles.heading}><h2>게임 내용 편집</h2><Link href={`/admin/games/${id}/edit`}>전체 설정 →</Link></div>
    <div className={styles.actions}>
      <Link href={`/admin/content?game=${id}`}>문항 {game.itemCount}개</Link>
      <Link href={`/admin/guides?game=${id}`}>진행 팁</Link>
      <Link href={`/admin/media?game=${id}`}>미디어</Link>
      <Link href={`/admin/backups?game=${id}`}>백업</Link>
    </div>
    {conflict && <div role="alert">
      <p>초안 작성 후 서버가 변경됐습니다. 아래 초안과 서버 내용을 비교하세요.</p>
      <details><summary>서버 내용 확인</summary><p>{game.name}</p><p>{game.description}</p><p>{game.host_script}</p>
        <ol>{game.rule_steps.map((step,i) => <li key={i}>{step}</li>)}</ol></details>
      <button type="button" onClick={() => { setConflict(false); change(fields); }}>초안을 기준으로 계속 편집</button>
    </div>}
    <fieldset disabled={busy || conflict}>
      <label>게임 이름<input required maxLength={100} value={fields.name} onChange={e => change({ name: e.target.value })}/></label>
      <label>게임 설명<textarea required rows={3} maxLength={1000} value={fields.description} onChange={e => change({ description: e.target.value })}/></label>
      <label>진행자 첫 멘트<textarea required rows={3} maxLength={1000} value={fields.host_script} onChange={e => change({ host_script: e.target.value })}/></label>
      <div className={styles.heading}><strong>진행 순서</strong>
        <button type="button" onClick={() => change({ rule_steps: [...fields.rule_steps, ""] })}>＋ 단계 추가</button>
      </div>
      {fields.rule_steps.map((step,i) => <div key={i} className={styles.step}>
        <b>{i+1}</b><input aria-label={`진행 순서 ${i+1}`} required maxLength={1000} value={step}
          onChange={e => change({ rule_steps: fields.rule_steps.map((value,n) => n === i ? e.target.value : value) })}/>
        {fields.rule_steps.length > 3 && <button type="button" aria-label={`${i+1}단계 삭제`}
          onClick={() => change({ rule_steps: fields.rule_steps.filter((_,n) => n !== i) })}>삭제</button>}
      </div>)}
    </fieldset>
    <footer>
      <small role="status">{status}</small>
      <button type="button" disabled={busy || (!dirty && !saved)} onClick={reset}>초안 취소</button>
      <button className={styles.primary} disabled={busy || !dirty || conflict}>{busy ? "저장 중…" : game.moderation_status === "published" ? "저장 및 공개 반영" : "변경 저장"}</button>
    </footer>
  </form>;
}
