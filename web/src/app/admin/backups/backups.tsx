"use client";

import Choices from "@/app/admin/choices";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ManagedGame } from "../content/data";
import styles from "../page.module.css";

type Backup = {
  id: string; created: string; reason: string;
  games: { id: string; name: string; count: number }[];
};
type Preview = { token: string; current_items: number; changed: number };

export default function Backups({ games, initial }: { games: ManagedGame[]; initial: string }) {
  const db = createSupabaseBrowserClient();
  const [game, setGame] = useState(initial);
  const [history, setHistory] = useState<Backup[]>([]);
  const [selected, setSelected] = useState("");
  const [target, setTarget] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const [version, setVersion] = useState(0);
  const snapshot = history.find(row => row.id === selected);
  const scope = snapshot?.games.filter(row => !target || row.id === target) ?? [];
  const itemCount = scope.reduce((sum,row) => sum + row.count, 0);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await db.rpc("admin_backups");
      if (!active) return;
      if (error) setNotice("백업 목록을 읽을 수 없습니다. DB 업데이트와 권한을 확인하세요.");
      else setHistory(data);
      setBusy(false);
    }
    void load();
    return () => { active = false; };
  }, [db, version]);

  function selectBackup(id: string) {
    setPreview(undefined);
    setTarget("");
    setSelected(id);
  }

  async function run(action: "create" | "download" | "preview" | "restore") {
    if (busy) return;
    if (action === "restore" && (!preview || !confirm(`공식 게임 ${scope.length}개의 백업 내용을 적용할까요? 기존 서버 작업본을 교체합니다. 공개본은 유지됩니다.`))) return;
    setBusy(true);
    setNotice("");
    try {
      if (action === "create") {
        const { data, error } = await db.rpc("admin_backup", { p_game: game || null });
        if (error) throw error;
        selectBackup(data);
        setNotice("서버 백업을 만들었습니다.");
        setVersion(v => v+1);
      } else if (action === "download") {
        const { data, error } = await db.rpc("admin_backups", { p_id: selected });
        if (error || !data) throw Error();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
        link.download = "recplus-" + selected + ".json";
        link.click();
        URL.revokeObjectURL(link.href);
      } else {
        const { data, error } = await db.rpc("admin_restore", {
          p_id: selected, p_game: target || null, p_token: action === "preview" ? null : preview?.token,
        });
        if (error) throw error;
        if (action === "preview") setPreview(data);
        else {
          selectBackup(data.backup_id);
          setNotice(`${data.restored}개 작업본을 복원했어요. 작업실에서 확인 후 직접 공개하세요.`);
          setVersion(v => v+1);
        }
      }
    } catch (error) {
      setPreview(undefined);
      setNotice((error as { message?: string })?.message === "restore_conflict"
        ? "미리보기 이후 데이터가 바뀌었습니다. 다시 비교하세요."
        : "처리 결과를 확인할 수 없어요. 목록을 새로고침하고 DB 설정과 연결을 확인하세요.");
    } finally { setBusy(false); }
  }

  return <main className={styles.page}>
    <h1>백업 및 복원</h1>
    <section className={styles.panel}>
      <h2>공식 게임 원본 백업</h2>
      <p>서버 작업본은 제외합니다. 분류·문항팩, 게임 설정, 설명, 진행 멘트, 순서, 문항, 인정 답안, 가이드, 방송 기록과 미디어 연결을 저장합니다. 미디어 원본 파일과 기기 초안은 별도로 보관하세요.</p>
      <div className={styles.controls}>
        <Choices searchable label="백업 대상" disabled={busy} value={game} change={e => setGame(e)} options={[{value:"",label:"공식 게임 전체 · 휴지통 포함"},...games.map(row => ({value:row.id,label:row.name}))]} />
        <button className={styles.primary} disabled={busy} onClick={() => run("create")}>지금 백업</button>
      </div>
    </section>
    <p role="status" className={styles.notice}>{busy ? "처리 중…" : notice}</p>
    <div className={styles.workspace}>
      <section className={styles.sidebar}>
        <h2>백업 이력</h2>
        <div className={styles.list}>
          {!busy && !history.length && <p>저장된 백업이 없습니다.</p>}
          {history.map(row => <button key={row.id} disabled={busy} aria-pressed={row.id === selected} onClick={() => selectBackup(row.id)}>
            <strong>{row.games.length === 1 ? row.games[0].name : `공식 게임 ${row.games.length}개`}</strong>
            <small>{row.reason === "manual" ? "수동" : row.reason === "before_publish" ? "공개 직전" : "복원 직전"} · {new Date(row.created).toLocaleString("ko-KR")}</small>
          </button>)}
        </div>
      </section>
      <section className={styles.panel}>
        {!snapshot ? <p>백업을 선택하면 현재 데이터와 비교할 수 있어요.</p> : <>
          <div className={styles.heading}><h2>복원 범위</h2><button disabled={busy} onClick={() => run("download")}>백업 JSON 내보내기</button></div>
          <p>서버 백업에서 복원합니다. 내보낸 JSON은 외부 보관용입니다. 현재 공개·보관·휴지통 상태는 유지됩니다.</p>
          <div className={styles.controls}>
            <Choices searchable label="복원 대상" disabled={busy} value={target} change={e => { setTarget(e); setPreview(undefined); }} options={[{value:"",label:"백업에 포함된 게임 전체"},...snapshot.games.map(row => ({value:row.id,label:row.name+" · "+row.count+"문항"}))]} />
            <button disabled={busy} onClick={() => run("preview")}>복원 미리보기</button>
          </div>
          {preview && <div className={styles.notice}>
            <strong>대상 {scope.length}개 · 변경 {preview.changed}개</strong>
            <p>현재 문항 {preview.current_items}개 → 복원 후 {itemCount}개</p>
            <p>서버 작업본이 백업 시점의 내용으로 교체됩니다. 이후 추가한 문항도 제거되며 복원 직전 상태는 자동 백업됩니다.</p>
            <button className={styles.primary} disabled={busy || !preview.changed} onClick={() => run("restore")}>작업본으로 복원</button>
          </div>}
        </>}
      </section>
    </div>
  </main>;
}
