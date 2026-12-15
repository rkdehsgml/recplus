"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Papa from "papaparse";
import { MediaFile, type Stage } from "@/app/ui/item-media";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Item } from "@/lib/content-items";
import type { ManagedGame } from "../content/data";
import { type Asset, sampleFiles, uploadAsset } from "./upload";
import styles from "./page.module.css";

type Binding = { asset_id: string; item_id: string; stage: Stage; position: number; start_ms: number; clip_ms: number | null };
const stages = { question: "문제", hint: "힌트", answer: "정답" };
const conflict = "item_id,stage,position";

function binding(asset: Asset, item: string, stage: Stage, start: number, length: number): Binding {
  const audio = asset.kind === "audio";
  const startMs = audio ? Math.round(start * 1000) : 0;
  const clip = audio && length !== 0 ? Math.round(length * 1000) : null;
  if (audio && (!Number.isFinite(start) || !Number.isFinite(length) || startMs < 0 ||
    (clip !== null && clip <= 0) || startMs >= asset.duration_ms! || startMs + (clip ?? 0) > asset.duration_ms!)) {
    throw Error("음악 길이 안에서 재생 구간을 설정하세요.");
  }
  return { asset_id: asset.id, item_id: item, stage, position: audio ? 1 : 0, start_ms: startMs, clip_ms: clip };
}

export default function Library({ game, games, items }: { game: string; games: ManagedGame[]; items: Item[] }) {
  const router = useRouter();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [links, setLinks] = useState<Binding[]>([]);
  const [item, setItem] = useState(items[0]?.id ?? "");
  const [stage, setStage] = useState<Stage>("question");
  const [search, setSearch] = useState("");
  const [rights, setRights] = useState("");
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(0);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [csv, setCsv] = useState("");
  const asset = assets.find(row => row.id === selected);
  const connected = links.filter(row => row.item_id === item && row.stage === stage);
  const db = createSupabaseBrowserClient();

  useEffect(() => {
    let active = true;
    async function load() {
      const rows: Asset[] = [];
      for (;;) {
        const { data, error } = await db.from("media_assets").select("*").eq("state", "ready")
          .in("kind", ["image","audio"]).order("created_at", { ascending: false }).order("id")
          .range(rows.length, rows.length + 499);
        if (error) throw Error("미디어 DB 설정을 확인하세요.");
        rows.push(...data);
        if (data.length < 500) break;
      }
      const associations: Binding[] = [];
      for (let n = 0; n < items.length; n += 50) {
        const { data, error } = await db.from("game_item_media").select("*")
          .in("item_id", items.slice(n, n + 50).map(entry => entry.id)).in("position", [0,1]);
        if (error) throw Error("문항 연결 정보를 불러오지 못했어요.");
        associations.push(...data);
      }
      if (active) {
        setAssets(rows);
        setLinks(associations);
        setBusy(false);
      }
    }
    void load().catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [db, items]);

  function choose(id: string) {
    setSelected(id);
    setStart(0);
    setLength(0);
  }

  async function perform(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage("처리 중…");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "요청에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }

  function upload(files?: File[]) {
    void perform(async () => {
      const note = files ? rights.trim() : "레크플러스 기본 카드와 자체 제작 테스트 멜로디";
      if (!note) throw Error("먼저 출처와 이용 근거를 입력하세요.");
      const batch = files ?? await sampleFiles();
      const failures: string[] = [];
      for (const file of batch) {
        try {
          const result = await uploadAsset(file, note);
          setAssets(current => [result, ...current.filter(entry => entry.id !== result.id)]);
          choose(result.id);
        } catch (error) {
          failures.push(file.name + " · " + (error instanceof Error ? error.message : "업로드 실패"));
        }
      }
      setSearch("");
      return `${batch.length - failures.length}개 파일 준비 완료 · 중복 파일은 기존 원본 사용 ${failures.join(" / ")}`;
    });
  }

  async function connect(rows: Binding[]) {
    const key = (row: Binding) => JSON.stringify([row.item_id, row.stage, row.position]);
    const keys = new Set(rows.map(key));
    if (keys.size !== rows.length) throw Error("같은 문항과 단계에는 이미지와 음악을 각각 하나씩 연결하세요.");
    if (links.some(row => keys.has(key(row))) && !confirm("기존 연결을 교체할까요?")) return "교체를 취소했어요.";
    const { error } = await db.from("game_item_media").upsert(rows, { onConflict: conflict });
    if (error) throw Error("저장 실패. 문항과 재생 구간을 확인해주세요.");
    setLinks(current => [...current.filter(row => !keys.has(key(row))), ...rows]);
    return `${rows.length}건 연결 완료`;
  }

  function downloadTemplate() {
    const rows = items.map(entry => ({
      item_id: entry.id, filename: "", stage: "question", start: 0, length: 0, prompt: entry.prompt,
    }));
    const csvText = Papa.unparse(rows, { escapeFormulae: true });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF", csvText], { type: "text/csv;charset=utf-8" }));
    link.download = game + "-media.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importCsv() {
    void perform(async () => {
      const parsed = Papa.parse<Record<string,string>>(csv.trim(), { header: true, skipEmptyLines: true });
      if (parsed.errors.length || !parsed.data.some(row => row.filename?.trim()) || parsed.data.length > 500) throw Error("CSV 형식과 행 수(1~500)를 확인하세요.");
      const rows = parsed.data.flatMap((record, index) => {
        if (!record.filename?.trim()) return [];
        const matches = assets.filter(row => row.title === record.filename);
        const step = record.stage || "question";
        if (matches.length !== 1 || !items.some(row => row.id === record.item_id) || !Object.hasOwn(stages, step)) {
          throw Error(`${index + 2}행의 문항 ID, 파일명 또는 단계를 확인하세요.`);
        }
        return binding(matches[0], record.item_id, step as Stage, Number(record.start || 0), Number(record.length || 0));
      });
      return connect(rows);
    });
  }

  function unlink(row: Binding) {
    void perform(async () => {
      const { error } = await db.from("game_item_media").delete().match({
        item_id: row.item_id, stage: row.stage, position: row.position, asset_id: row.asset_id,
      }).select("item_id").single();
      if (error) throw Error("해제하지 못했어요. 새로고침 후 확인하세요.");
      setLinks(current => current.filter(entry => entry !== row));
      return "연결을 해제했어요.";
    });
  }
  const linked = new Set(links.map(row => row.item_id));
  return <main className={styles.page}>
    <Link href="/admin">‹ 관리자 대시보드</Link>
    <h1>미디어 라이브러리</h1>
    <p role="status">{message}</p>
    <fieldset disabled={busy} className={styles.layout}>
      <section>
        <h2>음악과 이미지 <small>{assets.length}개</small></h2>
        <label>출처 및 이용 근거<input value={rights} placeholder="예: 직접 제작" onChange={e => setRights(e.target.value)} /></label>
        <label className={styles.drop} onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault();
          if (!busy) upload(Array.from(e.dataTransfer.files));
        }}>파일을 끌어 놓거나 선택하세요
          <small>JPG, PNG, WebP, MP3, WAV, M4A, OGG · 파일당 25MB</small>
          <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp3,.wav,.m4a,.ogg" onChange={e => {
            if (e.target.files?.length) upload(Array.from(e.target.files));
            e.target.value = "";
          }} />
        </label>
        <button onClick={() => upload()}>예시 음악과 이미지 등록</button>
        <input aria-label="파일 검색" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="파일명 검색" />
        <div className={styles.list}>
          {assets.filter(row => row.title.toLowerCase().includes(search.trim().toLowerCase())).map(row =>
            <button key={row.id} aria-pressed={row.id === selected} onClick={() => choose(row.id)}>
              {row.title}<small>{row.kind === "audio" ? `${row.duration_ms! / 1000}초` : "이미지"}</small>
            </button>)}
        </div>
      </section>
      <section>
        <h2>문항 연결</h2>
        <label>공식 게임<select value={game} onChange={e => router.push("/admin/media?game=" + encodeURIComponent(e.target.value))}>
          {games.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <label>문항 · 미연결 {items.length - linked.size}개<select value={item} onChange={e => setItem(e.target.value)}>
          {items.map((row,i) => <option key={row.id} value={row.id}>{i+1}. {row.prompt}{linked.has(row.id) ? " · 연결됨" : ""}</option>)}
        </select></label>
        <Link href={"/admin/content?game=" + encodeURIComponent(game)}>문항 관리 →</Link>
        <label>표시 단계<select value={stage} onChange={e => setStage(e.target.value as Stage)}>
          {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {connected.map(row => <div className={styles.row} key={row.position}>
          <button type="button" className={styles.linked} onClick={() => {
            setSelected(row.asset_id);
            setStart(row.start_ms / 1000);
            setLength((row.clip_ms ?? 0) / 1000);
          }}>
            {assets.find(entry => entry.id === row.asset_id)?.title ?? "사용 불가"}
            {row.position === 1 && <small>{row.start_ms / 1000}초부터 {row.clip_ms ? row.clip_ms / 1000 + "초간" : "끝까지"}</small>}
          </button>
          <button onClick={() => unlink(row)}>연결 해제</button>
        </div>)}
        {asset && <>
          <strong>{asset.title}</strong>
          {asset.kind === "audio" && <div className={styles.row}>
            <label>시작(초)<input type="number" min="0" step="0.1" value={start} onChange={e => setStart(Number(e.target.value))} /></label>
            <label>길이(초) · 0은 끝까지<input type="number" min="0" step="0.1" value={length} onChange={e => setLength(Number(e.target.value))} /></label>
          </div>}
          <MediaFile media={{ ...asset, stage, start_ms: start * 1000, clip_ms: length * 1000 || null }} />
          <button className={styles.primary} disabled={!item} onClick={() => void perform(() => connect([binding(asset, item, stage, start, length)]))}>선택한 문항에 연결</button>
        </>}
        <details><summary>CSV로 여러 문항 연결</summary>
          <button disabled={!items.length} onClick={downloadTemplate}>문항별 CSV 양식 받기</button>
          <p>선택한 문항 ID · {item}</p>
          <p>단계는 question, hint, answer 중 하나를 사용하세요. 시간 단위는 초입니다.</p>
          <textarea aria-label="CSV 붙여넣기" rows={5} value={csv} onChange={e => setCsv(e.target.value)} placeholder="item_id,filename,stage,start,length" />
          <button onClick={importCsv}>CSV 연결 적용</button>
        </details>
      </section>
    </fieldset>
  </main>;
}
