"use client";

import { editorAccess, enqueueGame, synchronizeGames } from "@/lib/admin-queue";
import QueueStatus from "../queue-status";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BrandSelect from "@/app/ui/brand-select";
import { getAdminAccess, type AdminAccess } from "@/lib/admin-access";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  archetypeLabels,
  archetypes,
  difficultyLabels,
  eventContextLabels,
  eventContexts,
  gameOriginLabels,
  gameOrigins,
  gameSeries,
  gameSeriesLabels,
  phaseLabels,
  phases,
  placeLabels,
  places,
  type Archetype,
  type EventContext,
  type GameDifficulty,
  type GameItemKind,
  type GameOrigin,
  type GameSeries,
  type Phase,
  type Place,
  type PlayMode,
} from "@/lib/game-types";
import styles from "./new/page.module.css";
import editorStyles from "./game-editor.module.css";

type ItemDraft = {
  answer: string;
  hint: string;
  key: string;
  kind: GameItemKind;
  prompt: string;
};

type EditableGameRow = {
  archetype: Archetype;
  contexts: string[];
  description: string;
  difficulty: GameDifficulty | null;
  duration_minutes: number;
  energy: number;
  game_items: Array<{ answer: string | null; hint: string | null; id: string; kind: GameItemKind; position: number; prompt: string }> | null;
  host_script: string;
  mode: PlayMode;
  name: string;
  origin: GameOrigin | null;
  people_max: number | null;
  people_min: number | null;
  phase: Phase;
  places: string[];
  preparations: string[];
  rule_steps: string[];
  series: string[];
  updated_at: string;
  source: "official" | "user";
  moderation_status: "archived" | "draft" | "pending_review" | "published" | "rejected";
  submission_note: string | null;
  submitted_at: string | null;
  sharing_consent_at: string | null;
  review_note: string | null;
  visibility: "private" | "public" | "unlisted";
};

type GameEditorProps = { gameId?: string; mode: "create" | "edit" };

function emptyItem(key: string): ItemDraft {
  return { key, kind: "quiz", prompt: "", answer: "", hint: "" };
}

function asKnownValues<T extends string>(values: readonly T[], input: string[] | null | undefined, fallback: T[]): T[] {
  const selected = (input ?? []).filter((value): value is T => values.includes(value as T));
  return selected.length ? selected : fallback;
}

export default function GameEditor({ gameId, mode: editorMode }: GameEditorProps) {
  const router = useRouter();
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [loaded, setLoaded] = useState(editorMode === "create");
  const [loadError, setLoadError] = useState("");
  const [lastUpdate, setLastUpdate] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [archetype, setArchetype] = useState<Archetype>("TALK");
  const [origin, setOrigin] = useState<GameOrigin>("classic");
  const [selectedSeries, setSelectedSeries] = useState<GameSeries[]>([]);
  const [phase, setPhase] = useState<Phase>("main");
  const [duration, setDuration] = useState(10);
  const [mode, setMode] = useState<PlayMode>("both");
  const [energy, setEnergy] = useState(3);
  const [difficulty, setDifficulty] = useState<GameDifficulty>("easy");
  const [selectedPlaces, setSelectedPlaces] = useState<Place[]>(["room"]);
  const [selectedContexts, setSelectedContexts] = useState<EventContext[]>(["mt"]);
  const [peopleMin, setPeopleMin] = useState(4);
  const [peopleMax, setPeopleMax] = useState(30);
  const [preparations, setPreparations] = useState("없음");
  const [hostScript, setHostScript] = useState("");
  const [steps, setSteps] = useState(["", "", ""]);
  const [items, setItems] = useState<ItemDraft[]>([emptyItem("item-1")]);
  const [publishNow, setPublishNow] = useState(true);
  const [gameSource, setGameSource] = useState<"official" | "user">("official");
  const [moderationStatus, setModerationStatus] = useState<EditableGameRow["moderation_status"]>("draft");
  const [submissionNote, setSubmissionNote] = useState("");
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [sharingConsentAt, setSharingConsentAt] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [draftKey, setDraftKey] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [registrationId, setRegistrationId] = useState("");
  const [queued, setQueued] = useState(false);
  const formData = {
    name, description, archetype, origin, selectedSeries, phase, duration, mode, energy,
    difficulty, selectedPlaces, selectedContexts, peopleMin, peopleMax, preparations,
    hostScript, steps, items, publishNow,
  };
  type GameDraft = typeof formData;
  const snapshot = JSON.stringify({ ...formData, registrationId });

  useEffect(() => {
    if (!draftKey || queued) return;
    try {
      localStorage.setItem(draftKey, snapshot);
      queueMicrotask(() => setDraftStatus("이 기기에 자동 저장됨"));
    } catch {
      queueMicrotask(() => setDraftStatus("기기 저장 공간을 확인하세요. 자동 저장 실패"));
    }
  }, [draftKey, snapshot, queued]);

  useEffect(() => {
    let active = true;

    async function load() {
      const currentAccess = editorMode === "create" ? await editorAccess() : await getAdminAccess();
      if (!active) return;
      if (currentAccess.status === "admin" && editorMode === "create") {
        const key = "recplus:new-game:v1:" + currentAccess.userId;
        const saved = localStorage.getItem(key);
        const draft = saved ? JSON.parse(saved) as GameDraft & { registrationId?: string } : null;
        setRegistrationId(draft?.registrationId ?? `official-${crypto.randomUUID()}`);
        if (draft) {
          setName(draft.name);
          setDescription(draft.description);
          setArchetype(draft.archetype);
          setOrigin(draft.origin);
          setSelectedSeries(draft.selectedSeries);
          setPhase(draft.phase);
          setDuration(draft.duration);
          setMode(draft.mode);
          setEnergy(draft.energy);
          setDifficulty(draft.difficulty);
          setSelectedPlaces(draft.selectedPlaces);
          setSelectedContexts(draft.selectedContexts);
          setPeopleMin(draft.peopleMin);
          setPeopleMax(draft.peopleMax);
          setPreparations(draft.preparations);
          setHostScript(draft.hostScript);
          setSteps(draft.steps);
          setItems(draft.items);
          setPublishNow(draft.publishNow);
        }
        setDraftKey(key);
      }
      setAccess(currentAccess);
      if (currentAccess.status !== "admin" || editorMode !== "edit" || !gameId) return;

      const supabase = createSupabaseBrowserClient();
      const { data, error: gameError } = await supabase
        .from("games")
        .select("updated_at, name, archetype, origin, series, phase, duration_minutes, places, mode, energy, description, host_script, rule_steps, people_min, people_max, contexts, preparations, difficulty, source, visibility, moderation_status, submission_note, submitted_at, sharing_consent_at, review_note, game_items ( id, kind, prompt, answer, hint, position )")
        .eq("id", gameId).is("trashed_at", null)
        .single();

      if (!active) return;
      if (gameError || !data) {
        setLoadError("게임 정보를 불러오지 못했어요. 게임이 삭제되었거나 관리자 권한을 확인해주세요.");
        return;
      }

      const game = data as unknown as EditableGameRow;
      setLastUpdate(game.updated_at);
      setName(game.name);
      setDescription(game.description);
      setArchetype(game.archetype);
      setOrigin(gameOrigins.includes(game.origin as GameOrigin) ? game.origin as GameOrigin : "classic");
      setSelectedSeries(asKnownValues(gameSeries, game.series, []));
      setPhase(game.phase);
      setDuration(game.duration_minutes);
      setMode(game.mode);
      setEnergy(game.energy);
      setDifficulty(game.difficulty ?? "moderate");
      setSelectedPlaces(asKnownValues(places, game.places, ["room"]));
      setSelectedContexts(asKnownValues(eventContexts, game.contexts, ["mt"]));
      setPeopleMin(game.people_min ?? 1);
      setPeopleMax(game.people_max ?? Math.max(1, game.people_min ?? 1));
      setPreparations((game.preparations ?? []).join(", "));
      setHostScript(game.host_script);
      setSteps(game.rule_steps?.length ? game.rule_steps : ["", "", ""]);
      if (game.source === "user") setItems((game.game_items ?? []).slice().sort((left, right) => left.position - right.position).map((item) => ({
        key: item.id,
        kind: item.kind,
        prompt: item.prompt,
        answer: item.answer ?? "",
        hint: item.hint ?? "",
      })));
      setPublishNow(game.visibility === "public");
      setGameSource(game.source);
      setModerationStatus(game.moderation_status);
      setSubmissionNote(game.submission_note ?? "");
      setSubmittedAt(game.submitted_at);
      setSharingConsentAt(game.sharing_consent_at);
      setReviewNote(game.review_note ?? "");
      setLoaded(true);
    }

    void load().catch(() => { if (active) setLoadError("기기 저장소와 네트워크 연결을 확인해 주세요."); });
    return () => { active = false; };
  }, [editorMode, gameId]);

  useEffect(() => {
    if (access?.status !== "admin") return;
    const { data } = createSupabaseBrowserClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== access.userId)) {
        setAccess({ status: "signed-out" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [access]);

  function togglePlace(place: Place) {
    setSelectedPlaces((current) => current.includes(place) ? current.filter((item) => item !== place) : [...current, place]);
  }

  function toggleContext(context: EventContext) {
    setSelectedContexts((current) => current.includes(context) ? current.filter((item) => item !== context) : [...current, context]);
  }

  function toggleSeries(series: GameSeries) {
    setSelectedSeries((current) => current.includes(series) ? current.filter((item) => item !== series) : [...current, series]);
  }

  function updateStep(index: number, value: string) {
    setSteps((current) => current.map((step, stepIndex) => stepIndex === index ? value : step));
  }

  function updateItem(key: string, patch: Partial<ItemDraft>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  function moveItem(index: number, direction: -1 | 1) {
    setItems((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedSteps = steps.map((step) => step.trim());
    const preparedItems = items
      .map((item) => ({ ...item, prompt: item.prompt.trim(), answer: item.answer.trim(), hint: item.hint.trim() }))
      .filter((item) => item.prompt);
    if (name.trim().length < 2) return setError("게임 이름을 두 글자 이상 입력해주세요.");
    if (description.trim().length < 8) return setError("게임을 설명하는 문장을 조금 더 적어주세요.");
    if (!selectedPlaces.length || !selectedContexts.length) return setError("가능한 장소와 추천 상황을 각각 하나 이상 골라주세요.");
    if (!hostScript.trim() || trimmedSteps.length < 3 || trimmedSteps.some((step) => !step)) return setError("진행 멘트와 세 단계 이상 진행 순서를 모두 채워주세요.");
    if (peopleMin < 1 || peopleMax < peopleMin) return setError("권장 인원 범위를 다시 확인해주세요.");
    if (preparedItems.some((item) => item.kind === "quiz" && !item.answer)) return setError("퀴즈 문항에는 정답을 입력해주세요.");

    if (saving || access?.status !== "admin") return;
    if (editorMode === "edit" && !navigator.onLine) return setError("기존 게임 수정은 연결 후 저장해 주세요.");

    setSaving(true);
    const supabase = createSupabaseBrowserClient();
    const id = editorMode === "create" ? registrationId : gameId;
    if (!id) {
      setSaving(false);
      setError("게임 식별자를 확인하지 못했어요.");
      return;
    }

    const gamePayload = {
      id,
      name: name.trim(),
      archetype,
      origin,
      series: selectedSeries,
      phase,
      duration_minutes: duration,
      places: selectedPlaces,
      mode,
      energy,
      description: description.trim(),
      host_script: hostScript.trim(),
      rule_steps: trimmedSteps,
      people_min: peopleMin,
      people_max: peopleMax,
      contexts: selectedContexts,
      preparations: preparations.split(/[\n,]/).map((item) => item.trim()).filter(Boolean),
      difficulty,
    };

    if (editorMode === "create") {
      try {
        await enqueueGame({ p_actor: access.userId, p_game: gamePayload, p_items: preparedItems, p_publish: publishNow });
      } catch {
        setSaving(false);
        setError("기기에 등록 대기 항목을 저장할 수 없어요. 저장 공간을 확인하세요.");
        return;
      }
      setQueued(true);
      if (localStorage.getItem(draftKey) === snapshot) localStorage.removeItem(draftKey);
      void synchronizeGames().catch(() => setError("연결 후 다시 시도해 주세요."));
      window.scrollTo(0, 0);
      return;
    }

    // The creation RPC rebuilds the entire item set. Existing official games
    // keep their item IDs and are managed independently in the CMS.
    const { error: saveError } = editorMode === "edit" && gameSource === "official"
      ? await supabase.from("games").update({
          ...gamePayload,
          visibility: publishNow ? "public" : "private",
          moderation_status: publishNow ? "published" : "draft",
          published_at: publishNow ? new Date().toISOString() : null,
        }).eq("id", id).eq("source", "official").eq("updated_at", lastUpdate).is("trashed_at", null).select("id").single()
      : await supabase.rpc("save_admin_game", {
          p_game: gamePayload,
          p_items: preparedItems,
          p_publish: publishNow,
        });
    if (saveError) {
      setSaving(false);
      setError(saveError.code === "PGRST116" ? "다른 기기에서 변경된 게임입니다. 새로고침 후 다시 확인하세요." : "저장하지 못했어요. 연결과 관리자 권한을 확인해주세요.");
      return;
    }

    router.replace("/admin/games");
    router.refresh();
  }

  async function review(decision: "published" | "rejected") {
    if (!gameId || gameSource !== "user") return;
    if (decision === "rejected" && !reviewNote.trim()) {
      setError("반려할 때는 사용자가 수정할 수 있도록 검토 메모를 남겨주세요.");
      return;
    }
    if (!window.confirm(decision === "published" ? "이 사용자 게임을 공개할까요?" : "이 게임을 반려할까요?")) return;
    setSaving(true);
    setError("");
    const { error: reviewError } = await createSupabaseBrowserClient().rpc("review_user_game", {
      p_game_id: gameId,
      p_decision: decision,
      p_review_note: reviewNote,
    });
    setSaving(false);
    if (reviewError) {
      setError("검토 결과를 저장하지 못했어요. 동의 기록과 현재 검수 상태를 확인해주세요.");
      return;
    }
    router.replace("/admin/games");
    router.refresh();
  }

  if (!access && loadError) return <main className={styles.state}>{loadError}</main>;
  if (!access) return <main className={styles.state}>관리자 권한을 확인하고 있어요…</main>;
  if (access.status !== "admin") return <main className={styles.state}><span>🔐</span><h1>관리자만 게임을 {editorMode === "create" ? "등록" : "수정"}할 수 있어요.</h1><p>관리자 역할을 연결한 뒤 다시 시도해주세요.</p><Link href="/admin">관리 화면으로</Link></main>;
  if (loadError) return <main className={styles.state}><span>⚠️</span><h1>게임을 열 수 없어요.</h1><p>{loadError}</p><Link href="/admin">관리 화면으로</Link></main>;
  if (!loaded) return <main className={styles.state}>게임 정보를 불러오고 있어요…</main>;

  const creating = editorMode === "create";
  return (
    <main className={styles.page}>
      <div className={styles.header}><Link href="/admin/games">← 게임 편집</Link><span>{creating ? "공식 게임 등록" : gameSource === "user" ? "사용자 게임 검수" : "공식 게임 편집"}</span></div>
      {creating && <QueueStatus owner={access.userId} />}
      {queued ? <section className={styles.section}>
        <h2>“{name}” 등록 요청을 기기에 저장했어요.</h2>
        {error && <p role="alert">{error}</p>}
        <p>대기 목록이 비면 서버 저장이 완료된 상태입니다.</p>
        <button type="button" className={styles.submit} onClick={() => window.location.reload()}>다음 게임 등록</button>
      </section> : <form className={styles.form} onSubmit={submit}>
        <section className={styles.intro}><h1>{creating ? "공식 게임 등록" : gameSource === "user" ? "사용자 게임 검수" : "공식 게임 수정"}</h1><span>{creating ? "진행 방법과 첫 문항을 입력하세요. 등록 후에도 문항을 추가할 수 있어요." : gameSource === "user" ? "제출 내용과 공개 동의를 확인하세요." : "기본 정보와 규칙을 수정하세요. 문항은 콘텐츠 관리에서 따로 편집할 수 있어요."}</span></section>

        {creating && <small role="status">{draftStatus}</small>}
        {gameSource === "user" && <section className={`${styles.section} ${editorStyles.reviewPanel}`}>
          <h2>제출 및 동의 기록</h2>
          <dl><div><dt>현재 상태</dt><dd>{moderationStatus}</dd></div><div><dt>제출 시각</dt><dd>{submittedAt ? new Date(submittedAt).toLocaleString("ko-KR") : "기록 없음"}</dd></div><div><dt>공개 동의</dt><dd>{sharingConsentAt ? new Date(sharingConsentAt).toLocaleString("ko-KR") : "동의 기록 없음"}</dd></div></dl>
          <label>신청자가 남긴 말<textarea value={submissionNote} readOnly /></label>
          <label>검토 메모<textarea value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={1000} placeholder="승인 참고사항 또는 반려 사유를 남겨주세요." /></label>
          {moderationStatus === "pending_review" && <div className={editorStyles.reviewActions}><button type="button" onClick={() => void review("rejected")} disabled={saving}>수정 요청으로 반려</button><button type="button" onClick={() => void review("published")} disabled={saving || !sharingConsentAt}>검수 승인 및 공개</button></div>}
        </section>}

        <section className={styles.section}>
          <h2>기본 정보</h2>
          <label>게임 이름<input value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 팀 대항 초성 퀴즈" maxLength={100} /></label>
          <label>게임 설명<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="누가, 어떤 상황에서, 무엇을 하며 즐기는 게임인지 적어주세요. 예: 팀별로 제한 시간 안에 초성을 보고 정답을 많이 맞히는 퀴즈예요." maxLength={1000} /></label>
          <div className={styles.columns}><label>게임 계보<BrandSelect value={origin} onValueChange={setOrigin} options={gameOrigins.map((item) => ({ value: item, label: gameOriginLabels[item] }))} /></label><label>게임 유형<BrandSelect value={archetype} onValueChange={setArchetype} options={archetypes.map((item) => ({ value: item, label: archetypeLabels[item] }))} /></label><label>추천 구간<BrandSelect value={phase} onValueChange={setPhase} options={phases.map((item) => ({ value: item, label: phaseLabels[item] }))} /></label></div>
          <span className={styles.label}>프로그램 컬렉션 <small>방송에서 확인한 포맷일 때만 선택</small></span><div className={styles.chips}>{gameSeries.map((series) => <button className={selectedSeries.includes(series) ? styles.selected : ""} type="button" onClick={() => toggleSeries(series)} key={series}>{gameSeriesLabels[series]}</button>)}</div>
        </section>

        <section className={styles.section}>
          <h2>추천 조건</h2>
          <span className={styles.label}>가능한 장소</span><div className={styles.chips}>{places.map((place) => <button className={selectedPlaces.includes(place) ? styles.selected : ""} type="button" onClick={() => togglePlace(place)} key={place}>{placeLabels[place]}</button>)}</div>
          <span className={styles.label}>추천 모임 상황</span><div className={styles.chips}>{eventContexts.map((context) => <button className={selectedContexts.includes(context) ? styles.selected : ""} type="button" onClick={() => toggleContext(context)} key={context}>{eventContextLabels[context]}</button>)}</div>
          <div className={styles.columns}><label>권장 최소 인원<input type="number" min="1" value={peopleMin} onChange={(event) => setPeopleMin(Number(event.target.value))} /></label><label>권장 최대 인원<input type="number" min="1" value={peopleMax} onChange={(event) => setPeopleMax(Number(event.target.value))} /></label></div>
          <div className={styles.columns}><label>권장 시간<BrandSelect value={duration} onValueChange={setDuration} options={[5, 10, 15, 20, 30, 45, 60].map((item) => ({ value: item, label: `${item}분` }))} /></label><label>진행 방식<BrandSelect value={mode} onValueChange={setMode} options={[{ value: "both", label: "팀·개인 모두" }, { value: "team", label: "팀전" }, { value: "personal", label: "개인전" }] as const} /></label></div>
          <div className={styles.columns}><label>에너지<BrandSelect value={energy} onValueChange={setEnergy} options={[1, 2, 3, 4, 5].map((item) => ({ value: item, label: `${item}단계` }))} /></label><label>진행 난이도<BrandSelect value={difficulty} onValueChange={setDifficulty} options={(Object.entries(difficultyLabels) as [GameDifficulty, string][]).map(([value, label]) => ({ value, label }))} /></label></div>
          <label>준비물 <small>쉼표 또는 줄바꿈으로 구분</small><input value={preparations} onChange={(event) => setPreparations(event.target.value)} placeholder="예: 점수판, 펜" maxLength={300} /></label>
        </section>

        <section className={styles.section}>
          <h2>진행 방법</h2>
          <label>진행자 첫 멘트<textarea value={hostScript} onChange={(event) => setHostScript(event.target.value)} placeholder="진행자가 그대로 읽을 수 있는 첫 안내 멘트를 적어주세요." maxLength={1000} /></label>
          <div className={styles.sectionHead}><div><p>참가자에게 보여줄 흐름을 순서대로 적어주세요. 최소 3단계부터 필요한 만큼 늘릴 수 있어요.</p></div><button type="button" onClick={() => setSteps((current) => [...current, ""])}>＋ 단계 추가</button></div>
          {steps.map((step, index) => <label className={`${styles.step} ${steps.length > 3 ? styles.stepExtended : ""}`} key={`${index}-${steps.length}`}><b>{index + 1}</b><input value={step} onChange={(event) => updateStep(index, event.target.value)} placeholder={`${index + 1}단계 진행 방법`} maxLength={1000} />{steps.length > 3 && <button type="button" className={editorStyles.removeStep} onClick={() => setSteps((current) => current.filter((_, stepIndex) => stepIndex !== index))}>삭제</button>}</label>)}
        </section>

        {!creating && gameSource === "official" && gameId ? (
          <section className={styles.section}>
            <h2>문제·제시어</h2>
            <Link className={editorStyles.contentLink} href={`/admin/content?game=${encodeURIComponent(gameId)}`}>문항 관리 →</Link>
            <Link className={editorStyles.contentLink} href={`/admin/guides?game=${encodeURIComponent(gameId)}`}>진행 팁 · 유행 시기 · 방송 기록 편집 →</Link>
          </section>
        ) : <section className={styles.section}>
          <div className={styles.sectionHead}><div><h2>문제·제시어</h2><p>문항을 고치거나 삭제하고, 위·아래 버튼으로 노출 순서를 바꿀 수 있어요.</p></div><button type="button" onClick={() => setItems((current) => [...current, emptyItem(`item-${crypto.randomUUID()}`)])}>＋ 문항 추가</button></div>
          <div className={styles.itemList}>{items.map((item, index) => <article className={styles.item} key={item.key}>
            <div className={styles.itemTop}><strong>{index + 1}번 문항</strong><span className={editorStyles.itemActions}><button type="button" onClick={() => moveItem(index, -1)} disabled={index === 0}>위로</button><button type="button" onClick={() => moveItem(index, 1)} disabled={index === items.length - 1}>아래로</button><button type="button" onClick={() => setItems((current) => current.filter((currentItem) => currentItem.key !== item.key))}>삭제</button></span></div>
            <div className={styles.columns}><label>유형<BrandSelect value={item.kind} onValueChange={(kind) => updateItem(item.key, { kind })} options={[{ value: "prompt", label: "질문 카드" }, { value: "quiz", label: "퀴즈" }, { value: "host-only", label: "진행자 전용 제시어" }] as const} /></label><label>내용<input value={item.prompt} onChange={(event) => updateItem(item.key, { prompt: event.target.value })} placeholder="예: 평생 치킨만 vs 평생 피자만" maxLength={3000} /></label></div>
            {item.kind === "quiz" && <div className={styles.columns}><label>정답<input value={item.answer} onChange={(event) => updateItem(item.key, { answer: event.target.value })} placeholder="예: 떡볶이" maxLength={3000} /></label><label>힌트 <small>선택</small><input value={item.hint} onChange={(event) => updateItem(item.key, { hint: event.target.value })} placeholder="예: 분식집 대표 메뉴" maxLength={3000} /></label></div>}
          </article>)}</div>
        </section>}

        {gameSource === "official" && <label className={styles.publish}><input type="checkbox" checked={publishNow} onChange={(event) => setPublishNow(event.target.checked)} /><span><b>{creating ? "등록 직후 라이브러리에 공개" : "저장 후 라이브러리에 공개"}</b><small>끄면 라이브러리에서 숨긴 초안으로 저장합니다.</small></span></label>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.submit} type="submit" disabled={saving}>{saving ? "저장 중…" : gameSource === "user" ? "검수 내용 저장 →" : publishNow ? (creating ? "공식 게임 등록 및 공개 →" : "변경사항 저장 및 공개 →") : "초안으로 저장 →"}</button>
      </form>}
    </main>
  );
}
