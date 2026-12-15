"use client";

import Choices from "@/app/admin/choices";
import { itemTargetFor } from "@/data/item-targets";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { emptyDraft, exportContent, itemKey, kinds, levels, maxBytes, normalized, reviewImport, type Draft, type Item } from "@/lib/content-items";
import { changeContent, type Change } from "./actions";
import type { ManagedGame } from "./data";
import styles from "./page.module.css";

type Props = { owner: string; games: ManagedGame[]; game: ManagedGame; items: Item[]; hasMetadata: boolean };
type Panel = "classify" | "edit" | "import" | "delete" | "preview";
const pageSize = 20;
const labels = { published: "공개 중", draft: "개발 중", archived: "보관됨" };

function KindSelect({ value, onChange }: { value: string; onChange: (kind: Draft["kind"]) => void }) {
  return <Choices label="문항 유형" value={value} change={e => onChange(e as Draft["kind"])} options={Object.entries(kinds).map(([value,label]) => ({value,label}))} />;
}

export default function ContentManager({ owner, games, game, items, hasMetadata }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [gameQuery, setGameQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [target, setTarget] = useState<Item | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [filename, setFilename] = useState("");
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLElement>(null);
  function goToPage(index: number) {
    setPage(index);
    list.current?.scrollIntoView({ block: "start" });
  }

  const gameList = games.filter(g => (!lowOnly || g.count < itemTargetFor({ id: g.id, source: "official" })) && normalized(g.name).includes(normalized(gameQuery)));
  const filtered = useMemo(() => {
    const needle = normalized(query);
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    if (kind === "duplicates") {
      for (const item of items) {
        const key = itemKey(item);
        if (seen.has(key)) duplicates.add(key);
        seen.add(key);
      }
    }
    return items.filter(item => (!kind || kind === item.kind || duplicates.has(itemKey(item)))
      && (!level || item.difficulty === level)
      && (!needle || [item.prompt, item.answer, item.hint, item.category].some(text => normalized(text).includes(needle))));
  }, [items, kind, level, query]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const review = useMemo(() => {
    if (!raw.trim()) return { rows: [], message: "" };
    try {
      return { rows: reviewImport(raw, game.id, draft.kind, items, hasMetadata, filename), message: "" };
    } catch (e) { return { rows: [], message: (e as Error).message }; }
  }, [raw, game.id, draft.kind, items, hasMetadata, filename]);
  const valid = review.rows.flatMap(row => !row.error && row.draft ? [row.draft] : []);

  const [draftNote,setDraftNote] = useState("");
  const [previous,setPrevious] = useState<Draft | null>(null);
  const keyFor = (item?: Item | null) => "recplus:item-draft:" + JSON.stringify([owner,game.id,item?.id ?? null]);

  function changeDraft(next: Draft) {
    setDraft(next);
    try {
      localStorage.setItem(keyFor(target),JSON.stringify({base:target,draft:next}));
      setDraftNote("이 기기에 초안 저장됨 · 서버 반영은 연결 후 저장하기를 눌러주세요.");
    } catch { setDraftNote("기기에 저장할 수 없어요. 이 창을 닫지 말고 연결 후 저장하세요."); }
  }

  function discardDraft() {
    if (!window.confirm("이 문항의 기기 초안을 버릴까요?")) return;
    localStorage.removeItem(keyFor(target));
    setPrevious(null);
    setDraftNote("");
    setDraft(target ?? {...emptyDraft,kind:items[0]?.kind ?? (game.archetype === "QUIZ" ? "quiz" : "prompt")});
  }

  function open(mode: Panel, item?: Item) {
    setTarget(item ?? null);
    setDraft(item ?? { ...emptyDraft, kind: items[0]?.kind ?? (game.archetype === "QUIZ" ? "quiz" : "prompt") });
    setPrevious(null);
    setDraftNote("");
    if (mode === "edit") {
      try {
        const saved = JSON.parse(localStorage.getItem(keyFor(item)) ?? "null");
        if (saved?.draft) {
          if (JSON.stringify(saved.base) !== JSON.stringify(item ?? null)) {
            setPrevious(saved.draft);
            setDraftNote("서버 문항이 변경됐어요. 현재 문항과 기기 초안을 비교해주세요.");
          } else {
            setDraft(saved.draft);
            setDraftNote("기기 초안을 불러왔어요. 확인 후 저장해주세요.");
          }
        }
      } catch { setDraftNote("기기 초안을 읽지 못했어요."); }
    }
    setPanel(mode);
    setRaw("");
    setFilename("");
    setError("");
    setNotice("");
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }

  function save(change: Change, success: string) {
    setError("");
    setNotice("");
    if (!navigator.onLine) {
      if (panel === "edit") changeDraft(draft);
      setError("오프라인에서는 서버에 반영할 수 없어요. 다시 연결한 뒤 저장해주세요.");
      return;
    }
    start(async () => {
      try {
        const message = await changeContent(owner, game.id, game.revision, change);
        if (message) { setError(message); return; }
        if (panel === "edit" || panel === "delete") {
          try { localStorage.removeItem(keyFor(target)); } catch { setNotice("기기 초안을 지우지 못했어요."); }
        }
        dialog.current?.close();
        if (change.type === "insert") {
          setKind(""); setQuery(""); setLevel("");
          goToPage(Math.floor((items.length + change.rows.length - 1) / pageSize));
        }
        setNotice(success);
        router.refresh();
      } catch {
        setError("저장 결과를 확인할 수 없어요. 새로고침 후 문항을 확인해 주세요.");
      }
    });
  }

  function download(format: "csv" | "json", sample = false) {
    const rows = sample ? [{ ...emptyDraft, kind: "quiz" as const, prompt: "[음식] ㄸㅂㅇ", answer: "떡볶이", hint: "분식" }] : filtered;
    const blob = new Blob([exportContent(game.id, rows, format, hasMetadata)], { type: format === "csv" ? "text/csv;charset=utf-8" : "application/json" });
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(blob);
    anchor.download = `${game.id}-${sample ? "sample" : "items"}.${format}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  }

  const published = game.moderation_status === "published";
  const title = panel === "classify" ? "문항 일괄 분류" : panel === "import" ? "문항 가져오기" : panel === "preview" ? "문항 미리보기"
    : panel === "delete" ? "이 문항을 삭제할까요?" : target ? "문항 수정" : "문항 추가";
  const gameLabel = (g: ManagedGame) => `${g.name} · ${g.count}개`;
  const gameUrl = (id: string) => `/admin/content?game=${encodeURIComponent(id)}`;

  return <main className={styles.page}>
    <Link className={styles.back} href="/admin">‹ 관리자 대시보드</Link>
    <h1>콘텐츠 관리</h1>
    <div className={styles.workspace}>
      <aside className={styles.sidebar}>
        <h2>공식 게임 <small>{games.length}</small></h2>
        <input type="search" aria-label="공식 게임 검색" placeholder="게임 검색" value={gameQuery} onChange={e => setGameQuery(e.target.value)} />
        <label><input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)} /> 목표 문항 수 미달</label>
        <nav aria-label="공식 게임">{gameList.map(g => <Link prefetch={false} key={g.id} href={gameUrl(g.id)}
          aria-current={game.id === g.id ? "page" : undefined}>{g.name}<small>{g.count}</small></Link>)}
          {!gameList.length && <p>해당하는 게임이 없어요.</p>}
        </nav>
      </aside>
      <div className={styles.mobile}><Choices searchable label="공식 게임 선택" value={game.id} change={e => router.push(gameUrl(e))} options={games.map(g => ({value:g.id,label:gameLabel(g)}))} /></div>
      <section ref={list} className={styles.content} aria-busy={pending}>
        <header>
          <div><small>{labels[game.moderation_status as keyof typeof labels] ?? game.moderation_status} · 문항 {items.length}개 / 목표 {itemTargetFor({ id: game.id, source: "official" })}개</small>
            <h2>{game.name}</h2></div>
          <div className={styles.actions}>
            <Link href={`/admin/games?game=${encodeURIComponent(game.id)}`}>설명·진행 멘트 편집</Link>
            <Link href={`/admin/media?game=${encodeURIComponent(game.id)}`}>미디어 연결</Link>
            <Link href={`/admin/guides?game=${encodeURIComponent(game.id)}`}>가이드와 방송 기록</Link>
            <button disabled={pending} onClick={() => open("import")}>가져오기</button>
            <button disabled={pending} className={styles.primary} onClick={() => open("edit")}>＋ 문항 추가</button>
          </div>
        </header>
        <div className={styles.tools}>
          <input type="search" placeholder={hasMetadata ? "문제, 정답, 힌트, 주제 검색" : "문제, 정답, 힌트 검색"} aria-label="문항 검색"
            value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} />
          <Choices label="유형 필터" value={kind} change={e => { setKind(e); setPage(0); }} options={[{value:"",label:"모든 유형"},...Object.entries(kinds).map(([value,label]) => ({value,label})),{value:"duplicates",label:"중복 문항"}]} />
          {hasMetadata && <Choices label="난이도 필터" value={level} change={e => { setLevel(e); setPage(0); }} options={[{value:"",label:"모든 난이도"},...Object.entries(levels).map(([value,label]) => ({value,label}))]} />}
        </div>
        <div className={styles.results}>
          <span>검색 결과 {filtered.length}개</span>
          {hasMetadata && filtered.length > 0 && <button disabled={pending} onClick={() => open("classify")}>현재 페이지 일괄 분류</button>}
          <span>내보내기 <button disabled={!filtered.length} onClick={() => download("csv")}>CSV</button>
            <button disabled={!filtered.length} onClick={() => download("json")}>JSON</button></span>
        </div>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {!filtered.length && <p className={styles.empty}>{items.length ? "검색 조건에 맞는 문항이 없어요." : "첫 문항을 추가하거나 파일을 가져오세요."}</p>}
        {filtered.slice(current * pageSize, (current + 1) * pageSize).map(item =>
          <article key={item.id} className={styles.row}>
            <button className={styles.prompt} disabled={pending} onClick={() => open("preview", item)}>
              <small>{kinds[item.kind]}{item.category && " · " + item.category}{item.difficulty && " · " + levels[item.difficulty]}</small>
              <strong>{item.prompt}</strong>{item.answer && <span>정답 · {item.answer}</span>}
            </button>
            <div className={styles.actions}>
              <button disabled={pending} onClick={() => open("edit", item)}>수정</button>
              <button disabled={pending} className={styles.danger} onClick={() => open("delete", item)}>삭제</button>
            </div>
          </article>)}
        {lastPage > 0 && <footer><button disabled={!current} onClick={() => goToPage(current - 1)}>이전</button>
          {current + 1} / {lastPage + 1}<button disabled={current === lastPage} onClick={() => goToPage(current + 1)}>다음</button></footer>}
      </section>
    </div>

    <dialog ref={dialog} className={styles.dialog} aria-labelledby="content-title" onClose={() => { setPanel(null); setRaw(""); setTarget(null); }} onCancel={e => { if (pending) e.preventDefault(); }}>
      <header><h2 id="content-title">{title}</h2><button aria-label="닫기" disabled={pending} onClick={() => dialog.current?.close()}>×</button></header>
      <p>{game.name}{panel !== "preview" && published && " · 저장하면 공개 게임에 바로 반영됩니다."}</p>
      <fieldset disabled={pending}>
        {panel === "classify" && <form onSubmit={event => {
          event.preventDefault();
          const ids = filtered.slice(current * pageSize, (current + 1) * pageSize).map(item => item.id);
          save({ type: "classify", ids, category: draft.category, difficulty: draft.difficulty }, `${ids.length}개 문항을 분류했어요.`);
        }}>
          <p>현재 페이지 {Math.min(pageSize, filtered.length - current * pageSize)}개에 적용합니다. 비워 둔 항목은 유지됩니다.</p>
          <label>주제<input maxLength={60} value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })} /></label>
          <div>난이도<Choices label="난이도" value={draft.difficulty} change={e => setDraft({ ...draft, difficulty: e as Draft["difficulty"] })} options={[{value:"",label:"유지"},...Object.entries(levels).map(([value,label]) => ({value,label}))]} /></div>
          <button className={styles.primary} disabled={!draft.category.trim() && !draft.difficulty}>일괄 적용</button>
        </form>}
        {panel === "edit" && <form onSubmit={e => {
          e.preventDefault();
          save(target ? { type: "edit", id: target.id, row: draft } : { type: "insert", rows: [draft] }, target ? "문항을 수정했어요." : "문항을 추가했어요.");
        }}>
          {draftNote && <p role="status">{draftNote}</p>}
          {previous && <div>
            <p>기기 초안 · {previous.prompt} / {previous.answer} / {previous.hint}</p>
            <button type="button" onClick={() => {changeDraft(previous);setPrevious(null);}}>초안으로 편집</button>
          </div>}
          {draftNote && <button type="button" onClick={discardDraft}>기기 초안 삭제</button>}
          <fieldset disabled={!!previous}>
          <KindSelect value={draft.kind} onChange={kind => changeDraft({ ...draft, kind })} />
          <label>문제 또는 제시어<textarea required maxLength={3000} rows={3} value={draft.prompt} onChange={e => changeDraft({ ...draft, prompt: e.target.value })} /></label>
          <label>정답{draft.kind !== "quiz" && " (선택)"}<input maxLength={3000} required={draft.kind === "quiz"} value={draft.answer} onChange={e => changeDraft({ ...draft, answer: e.target.value })} /></label>
          <label>힌트 (선택)<input maxLength={3000} value={draft.hint} onChange={e => changeDraft({ ...draft, hint: e.target.value })} /></label>
          {hasMetadata && <div className={styles.tools}>
            <input aria-label="주제" maxLength={60} value={draft.category} placeholder="주제 (선택)" onChange={e => changeDraft({ ...draft, category: e.target.value })} />
            <Choices label="난이도" value={draft.difficulty} change={e => changeDraft({ ...draft, difficulty: e as Draft["difficulty"] })} options={[{value:"",label:"난이도 (선택)"},...Object.entries(levels).map(([value,label]) => ({value,label}))]} />
          </div>}
          </fieldset>
          <button className={styles.primary} disabled={!!previous} type="submit">저장하기</button>
        </form>}
        {panel === "preview" && target && <>
          <div className={styles.preview}><small>{kinds[target.kind]}</small><strong>{target.prompt}</strong>
            {target.hint && <p>힌트 · {target.hint}</p>}{target.answer && <p>정답 · {target.answer}</p>}</div>
          <div className={styles.actions}>
            <button disabled={target === items[0]} onClick={() => save({ type: "move", id: target.id, direction: -1 }, "한 칸 위로 옮겼어요.")}>위로</button>
            <button disabled={target === items.at(-1)} onClick={() => save({ type: "move", id: target.id, direction: 1 }, "한 칸 아래로 옮겼어요.")}>아래로</button>
            <button className={styles.primary} onClick={() => open("edit",target)}>수정하기</button>
          </div>
        </>}
        {panel === "delete" && target && <>
          <strong>{target.prompt}</strong><p>삭제한 문항은 복구할 수 없어요.</p>
          <div className={styles.actions}><button onClick={() => dialog.current?.close()}>취소</button>
            <button className={styles.danger} onClick={() => save({ type: "delete", id: target.id }, "문항을 삭제했어요.")}>삭제하기</button></div>
        </>}
        {panel === "import" && <>
          <p>CSV·JSON 파일을 선택하거나 한 줄에 한 문항씩 붙여 넣으세요. 엑셀에서는 문제, 정답, 힌트 순으로 열을 복사하세요. 한 번에 최대 500개, 800KB까지 가능해요.</p>
          <div className={styles.tools}><KindSelect value={draft.kind} onChange={kind => setDraft({ ...draft, kind })} />
            <small>유형이 없는 행에 적용</small><button onClick={() => download("csv", true)}>예시 CSV</button></div>
          <input type="file" aria-label="파일 선택" accept=".csv,.json,.tsv,.txt" onChange={async e => {
            const file = e.target.files?.[0];
            if (!file) return;
            setRaw(""); setError("");
            if (file.size > maxBytes) return setError("파일 크기가 800KB를 초과합니다.");
            const input = e.currentTarget;
            try {
              const text = await file.text();
              if (!input.isConnected || input.files?.[0] !== file) return;
              if (!text.trim()) return setError("빈 파일입니다.");
              setFilename(file.name);
              setRaw(text);
            } catch { setError("파일을 읽지 못했어요."); }
          }} />
          <textarea rows={4} aria-label="문항 붙여넣기" value={raw} onChange={e => { setRaw(e.target.value); setError(""); }} placeholder="문제 또는 제시어를 붙여 넣으세요." />
          {review.message && <p role="alert">{review.message}</p>}
          {review.rows.length > 0 && <>
            <strong>등록 가능 {valid.length}개 · 중복 및 오류 {review.rows.length - valid.length}개 제외</strong>
            <ol className={styles.review}>{review.rows.map(({ number, error, draft }) =>
              <li key={number}>{number}. {draft?.prompt} {draft?.answer && " · " + draft.answer} {error && <b>{error}</b>}</li>)}</ol>
          </>}
          <button disabled={!valid.length} className={styles.primary} onClick={() => save({ type: "insert", rows: valid }, `문항 ${valid.length}개를 등록했어요.`)}>검토한 {valid.length}개 등록</button>
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {pending && <p role="status">저장 중…</p>}
    </dialog>
  </main>;
}
