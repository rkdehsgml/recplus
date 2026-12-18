"use client";

/**
 * [큐시트 타임라인 편집기]
 * - 추천된 게임 순서 변경, 게임 교체/추가/삭제, 게임별 배정 시간(분) 조정,
 *   출제 문항 직접 고르기(`QuestionPicker`), 분위기 흐름 자동 정렬(`arrangeByMoodFlow`), 최종 저장을 담당합니다.
 */
import Link from "next/link";
import { useRef, useLayoutEffect, useMemo, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { slotFor, useEventDraft, type EventDraft } from "@/components/layout/event-draft";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import QuestionPicker from "@/components/ui/question-picker";
import { arrangeByMoodFlow } from "@/engine/mood-flow";
import { fitsCurrentConditions, replaceGame, playModeFor, type RecommendedGame, type RecommendationInput } from "@/engine/recommend";
import { prepareCueSheet, prepareUpdate, type SavedCueSheet } from "@/lib/events/cuesheets";
import { persistPlan } from "@/lib/events/event-plan-store";
import { phaseLabels, places, placeLabels, type GameDefinition, type Phase } from "@/lib/games/game-types";
import { currentItemsFor } from "@/lib/games/item-packs";
import { selectedQuestions } from "@/lib/games/question-selection";
import { useItemPacks } from "@/lib/games/use-item-packs";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import styles from "./page.module.css";

type EditableCueProps = {
  games: GameDefinition[];
  initialCue: RecommendedGame[];
  input: RecommendationInput;
  existing?: SavedCueSheet;
  draft?: EventDraft;
};

function eventModeLabel(input: RecommendationInput) {
  if (input.mode === "team") return `🏆 ${input.teams?.length ?? 2}조 팀전`;
  if (input.mode === "personal") return "🙋 개인전";
  return `🔀 ${input.teams?.length ?? 2}조 팀전 + 개인 이벤트`;
}

export default function EditableCue({ games, initialCue, input: original, existing, draft }: EditableCueProps) {
  const [input,setInput] = useState<RecommendationInput>(()=>({
    people:original.people, place:original.place, mode:original.mode, targetMinutes:original.targetMinutes, teams:original.teams
  }));
  const [savedInput,setSavedInput] = useState(input);
  const [date,setDate] = useState(existing?.scheduledFor ?? draft?.plan?.date ?? "");
  const valid = input.people >= 1 && input.people <= 10000 && Number.isInteger(input.people)
    && input.targetMinutes >= 1 && input.targetMinutes <= 1440 && Number.isInteger(input.targetMinutes)
    && (input.mode === "personal" || !input.teams?.some(t => !t.name.trim()));
  const [cue, setCue] = useState(initialCue);
  const {packs,loaded} = useItemPacks();
  const [editing,setEditing] = useState<number | null>(null);
  const pools = useMemo(() => cue.map(game => currentItemsFor(game,packs,games)),[cue,packs,games]);
  const [name, setName] = useState(existing?.name ?? draft?.plan?.name ?? `${placeLabels[input.place]} ${input.targetMinutes}분 행사 플랜`);
  const [saveError, setSaveError] = useState("");
  const [persistedCue, setPersistedCue] = useState<SavedCueSheet | null>(existing ?? null);
  const savedId = savedInput === input && (persistedCue?.scheduledFor ?? "") === date && persistedCue && persistedCue.games === cue && persistedCue.name === name.trim() ? persistedCue.id : null;
  const [saveMessage, setSaveMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const slot = swapIndex === null ? undefined : cue[swapIndex];
  const [pickerOpen, setPickerOpen] = useState(false);
  const [onlyMatchingGames, setOnlyMatchingGames] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState<"all" | Phase>("all");
  const [gameQuery, setGameQuery] = useState("");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [sortMessage, setSortMessage] = useState("");
  const total = useMemo(() => cue.reduce((sum, game) => sum + game.allocatedDuration, 0), [cue]);
  const addableGames = useMemo(() => {
    const selectedIds = new Set(cue.map((game) => game.id));
    const query = gameQuery.trim().toLocaleLowerCase("ko-KR");
    return games
      .filter((game) => !selectedIds.has(game.id))
      .filter((game) => slot
        ? fitsCurrentConditions(game, { ...input, mode: slot.playMode })
        : !onlyMatchingGames || fitsCurrentConditions(game, input))
      .filter((game) => selectedPhase === "all" || game.phase === selectedPhase)
      .filter((game) => !query || `${game.name} ${game.description}`.toLocaleLowerCase("ko-KR").includes(query))
      .sort((left, right) => slot
        ? Number(right.phase === slot.phase) - Number(left.phase === slot.phase)
          || Math.abs(left.duration - slot.allocatedDuration) - Math.abs(right.duration - slot.allocatedDuration)
        : Number(fitsCurrentConditions(right, input)) - Number(fitsCurrentConditions(left, input)) || left.name.localeCompare(right.name, "ko"));
  }, [cue, gameQuery, games, input, onlyMatchingGames, selectedPhase, slot]);

  const { update, statusLabel } = useEventDraft();
  const previous = useRef({ input, date, name, cue, savedId });
  useLayoutEffect(() => {
    if (!draft) return;
    // Hydrating a remote snapshot is not an edit.
    const last = previous.current;
    if (last.input === input && last.date === date && last.name === name && last.cue === cue && last.savedId === savedId) return;
    previous.current = { input, date, name, cue, savedId };
    if (savedId) {
      update(null);
      return;
    }
    const form = draft.form && {
      ...draft.form, place: input.place, mode: input.mode, peopleInput: String(input.people),
      time: input.targetMinutes, teamCountInput: String(input.teams?.length ?? draft.form.teamNames.length),
      teamNames: input.teams?.map(team => team.name) ?? draft.form.teamNames,
    };
    update({ ...draft, form, plan: { input, name, date }, slots: cue.map(slotFor) });
  }, [draft, input, name, date, cue, savedId, update]);

  function moveGame(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= cue.length || toIndex >= cue.length) return;
    setCue((current) => {
      const next = [...current];
      const [movedGame] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, movedGame);
      return next;
    });
  }

  function handleDragStart(event: DragEvent<HTMLElement>, index: number) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
    setDraggedIndex(index);
  }

  function handleDrop(event: DragEvent<HTMLElement>, index: number) {
    event.preventDefault();
    const sourceIndex = draggedIndex ?? Number(event.dataTransfer.getData("text/plain"));
    if (Number.isInteger(sourceIndex)) moveGame(sourceIndex, index);
    setDraggedIndex(null);
    setDropIndex(null);
  }

  function changeMinutes(index: number, amount: -5 | 5) {
    setCue((current) => current.map((game, gameIndex) => gameIndex === index
      ? { ...game, allocatedDuration: Math.max(5, game.allocatedDuration + amount) }
      : game));
  }

  function remove(index: number) {
    setCue((current) => current.filter((_, gameIndex) => gameIndex !== index));
  }

  function openPicker(index: number | null) {
    setSwapIndex(index);
    setSelectedPhase("all");
    setOnlyMatchingGames(false);
    setGameQuery("");
    setPickerOpen(true);
  }

  function addGame(game: GameDefinition) {
    if (swapIndex !== null) {
      setCue((current) => replaceGame(current, swapIndex, game));
      setSortMessage("교체 완료 · " + game.name);
      setPickerOpen(false);
      return;
    }
    setCue((current) => [...current, {
      ...game,
      allocatedDuration: Math.max(5, game.duration),
      reason: "조건을 확인한 뒤 직접 큐시트에 추가한 게임이에요.",
      playMode: playModeFor(game, input.mode),
    }]);
  }

  function changePlayMode(index: number, playMode: "team" | "personal") {
    setCue((current) => current.map((game, gameIndex) => gameIndex === index ? { ...game, playMode } : game));
  }

  function arrangeCueByMood() {
    if (cue.length < 2) return;
    setCue((current) => arrangeByMoodFlow(current));
    setSortMessage("오프닝부터 피날레까지 분위기 흐름에 맞춰 정렬했어요.");
  }

  async function save() {
    if (!valid || !cue.length || !name.trim()) return;
    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const fields = { ...input, name:name.trim(), scheduledFor:date, games:cue };
      const candidate = persistedCue ? prepareUpdate({...persistedCue,...fields}) : prepareCueSheet(fields);
      const {saved,message} = await persistPlan(candidate,isSupabaseConfigured());
      setCue(current => current === cue ? saved.games : current);
      setPersistedCue(saved);
      setSavedInput(input);
      setSaveMessage(message);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "저장하지 못했어요. 연결과 저장 공간을 확인해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {draft && !savedId && <div className={styles.contextAction}>
        <Link href="/create">‹ 조건 수정</Link>
        <span role="status">{statusLabel}</span>
        <Link href="/games">게임 더 담기 ↗</Link>
      </div>}
      <section className={styles.intro}>
        <h1>{existing ? "행사 편집" : "행사 플랜"}</h1>
        <div className={styles.conditions}>
          <span>📍 {placeLabels[input.place]}</span><span>👥 {input.people}명</span><span>{eventModeLabel(input)}</span>
        </div>
        {input.teams?.length && <div className={styles.teamList}><span>조 이름</span>{input.teams.map((team) => <b key={team.id}>{team.name}</b>)}</div>}
      </section>

      <details className={styles.settings} open={!!existing}>
        <summary>행사 정보와 일정</summary>
        <div>
          <label>행사 이름<input maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
          <label>행사 날짜 · 선택<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
          <label>참여 인원<input type="number" min={1} max={10000} value={input.people||""} onChange={e=>setInput({...input,people:Number(e.target.value)})}/></label>
          <label>목표 시간(분)<input type="number" min={1} max={1440} value={input.targetMinutes||""} onChange={e=>setInput({...input,targetMinutes:Number(e.target.value)})}/></label>
          <label>장소<select value={input.place} onChange={e=>setInput({...input,place:e.target.value as RecommendationInput["place"]})}>{places.map(p=><option key={p} value={p}>{placeLabels[p]}</option>)}</select></label>
          <label>진행 방식<select value={input.mode} onChange={e=>{
            const mode=e.target.value as RecommendationInput["mode"];
            setInput({...input,mode,teams:mode==="personal"?undefined:input.teams});
            if(mode!=="both")setCue(cue.map(g=>({...g,playMode:playModeFor(g,mode)})));
          }}><option value="team">팀전</option><option value="personal">개인전</option><option value="both">혼합</option></select></label>
          {input.mode!=="personal" && <>
            <label>조 수<select value={input.teams?.length||2} onChange={e=>setInput({...input,teams:Array.from({length:Number(e.target.value)},(_,i)=>input.teams?.[i]??{id:"team-"+(i+1),name:i+1+"조"})})}>
              {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1}조</option>)}
            </select></label>
            {Array.from({length:input.teams?.length||2},(_,i)=><label key={i}>{i+1}조 이름<input maxLength={20} value={input.teams?.[i]?.name??i+1+"조"} onChange={e=>setInput({...input,teams:Array.from({length:input.teams?.length||2},(_,j)=>({id:input.teams?.[j]?.id??"team-"+(j+1),name:j===i?e.target.value:input.teams?.[j]?.name??j+1+"조"}))})}/></label>)}
          </>}
        </div>
        {!valid && <p role="alert">인원은 1~10,000명, 목표 시간은 1~1,440분으로 설정하고 조 이름을 채워 주세요.</p>}
      </details>
      <section className={styles.summary}>
        <div><span>현재 진행 시간</span><strong>{total}분</strong></div>
        <div><span>목표 시간</span><strong>{input.targetMinutes}분</strong></div>
        <p className={total === input.targetMinutes ? styles.matched : styles.unmatched}>
          {total === input.targetMinutes ? "목표 시간에 딱 맞아요." : `목표보다 ${Math.abs(total - input.targetMinutes)}분 ${total > input.targetMinutes ? "길어요" : "짧아요"}.`}
        </p>
      </section>

      <section className={styles.flow}>
        <span className={styles.flowMascot} aria-hidden="true"><ParrotMascot pose="peek-mc" /></span>
        <div className={styles.flowLead}><strong>분위기 흐름</strong><span>초반은 가볍게, 메인에서 끌어올리고 피날레로 마무리해요.</span><button type="button" onClick={arrangeCueByMood} disabled={cue.length < 2}>✦ 분위기 흐름대로 정렬</button>{sortMessage && <small role="status">{sortMessage}</small>}</div>
        <div className={styles.energy} aria-label="게임별 에너지 흐름">{cue.map((game, index) => <i key={`${game.id}-${index}`} style={{ height: `${game.energy * 18}%` }} />)}</div>
      </section>

      {cue.length ? (
        <section className={styles.list}>
          <div className={styles.reorderGuide}>
            <span className={styles.reorderIcon} aria-hidden="true">⠿</span>
            <div><strong>게임 순서 바꾸기</strong><span>왼쪽 화살표로 순서를 바꾸거나 손잡이를 끌어 옮기세요.</span></div>
            <span className={styles.reorderHint} aria-hidden="true">드래그 ↓</span>
          </div>
          {cue.map((game, index) => (
            <article
              className={`${styles.game} ${draggedIndex === index ? styles.dragging : ""} ${dropIndex === index && draggedIndex !== index ? styles.dragTarget : ""}`}
              key={`${game.id}-${index}`}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropIndex(index); }}
              onDragLeave={() => setDropIndex((current) => current === index ? null : current)}
              onDrop={(event) => handleDrop(event, index)}
            >
              <div className={styles.sequenceRail}>
                <span className={styles.number}><small>순서</small><b>{index + 1}</b></span>
                <button className={styles.dragHandle} type="button" draggable aria-label={`${game.name} 순서 변경. 이 손잡이를 끌어 이동하세요.`} onDragStart={(event) => handleDragStart(event, index)} onDragEnd={() => { setDraggedIndex(null); setDropIndex(null); }}>
                  <span aria-hidden="true">⠿</span><em>순서 변경</em>
                </button>
                <div className={styles.move}>
                  <button disabled={index === 0} aria-label={`${game.name} 위로`} onClick={() => moveGame(index,index-1)}>↑</button>
                  <button disabled={index === cue.length - 1} aria-label={`${game.name} 아래로`} onClick={() => moveGame(index,index+1)}>↓</button>
                </div>
              </div>
              <div className={styles.gameBody}>
                <div className={styles.gameTitle}><span>{phaseLabels[game.phase]}</span><em className={game.playMode === "team" ? styles.teamBadge : styles.personalBadge}>{game.playMode === "team" ? "🏆 팀전" : "🙋 개인전"}</em>{game.source === "custom" && <b>내 게임</b>}</div>
                <h2>{game.name}</h2>
                <p>{fitsCurrentConditions(game,input) ? game.reason : "현재 인원·장소·진행 방식과 맞지 않아요. 교체하거나 조건을 확인해 주세요."}</p>
                <div className={styles.script}><strong>진행 한마디</strong>{game.hostScript}</div>
                {loaded && (pools[index].length > 0 || game.selectedItemIds) && <div className={styles.questionControl}>
                  <button type="button" disabled={saving} onClick={() => setEditing(index)}>문항 선택</button>
                  <span>{game.selectedItemIds ? selectedQuestions(pools[index],game.selectedItemIds).length + " / " + pools[index].length + "개 선택" : "전체 " + pools[index].length + "개 사용"}</span>
                  {game.selectedItemIds && selectedQuestions(pools[index],game.selectedItemIds).length < game.selectedItemIds.length && <small>일부 문항을 찾을 수 없어요. 다시 선택해주세요.</small>}
                </div>}
                {game.mode === "both" && <div className={styles.playModeControl} aria-label={`${game.name} 진행 방식`}><span>이 게임은</span><button className={game.playMode === "team" ? styles.playModeActive : ""} type="button" onClick={() => changePlayMode(index, "team")}>팀전으로</button><button className={game.playMode === "personal" ? styles.playModeActive : ""} type="button" onClick={() => changePlayMode(index, "personal")}>개인전으로</button><span>진행</span></div>}
              </div>
              <div className={styles.gameControls} aria-label={`${game.name} 편집`}>
                <div className={styles.timeControls}>
                  <span>진행 시간</span>
                  <button onClick={() => changeMinutes(index, -5)} disabled={game.allocatedDuration <= 5} aria-label="5분 줄이기">−</button>
                  <strong>{game.allocatedDuration}분</strong>
                  <button onClick={() => changeMinutes(index, 5)} aria-label="5분 늘리기">＋</button>
                </div>
                <button type="button" className={styles.swapButton} disabled={saving} aria-label={game.name + " 교체"} onClick={() => openPicker(index)}>교체</button>
                <button className={styles.removeButton} onClick={() => remove(index)}>제외</button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className={styles.emptyCue}><span className={styles.emptyMascot} aria-hidden="true"><ParrotMascot pose="sit" /></span><h2>큐시트가 비어 있어요.</h2><p>추천 조건에 딱 맞는 게임이 없어도 라이브러리에서 직접 추가할 수 있어요.</p><button type="button" onClick={() => openPicker(null)}>게임 추가하기</button></section>
      )}

      {cue.length > 0 && <section className={styles.addBar}>
        <div><strong>다른 게임도 섞어볼까요?</strong><span>라이브러리에서 검색해 큐시트에 바로 추가할 수 있어요.</span></div>
        <button type="button" onClick={() => openPicker(null)}>＋ 게임 추가</button>
      </section>}

      {editing !== null && cue[editing] && <QuestionPicker name={cue[editing].name} items={pools[editing]} ids={cue[editing].selectedItemIds}
        close={() => setEditing(null)} apply={selectedItemIds => {
          setCue(current => current.map((game,i) => i === editing ? {...game,selectedItemIds} : game));
          setSaveMessage("");
          setEditing(null);
        }} />}
      {pickerOpen && createPortal(<div className={styles.modalBackdrop} role="presentation" onKeyDown={(event) => { if (event.key === "Escape") setPickerOpen(false); }} onMouseDown={() => setPickerOpen(false)}>
        <section className={styles.gameModal} role="dialog" aria-modal="true" aria-label={slot ? "게임 교체" : "라이브러리에서 게임 추가"} onMouseDown={(event) => event.stopPropagation()}>
          <div className={styles.modalHead}>
            <div><p>GAME LIBRARY</p><h2>{slot ? slot.name + " 교체" : "큐시트에 추가할 게임 찾기"}</h2>
              <span>{slot
                ? `${slot.allocatedDuration}분 · ${slot.playMode === "team" ? "팀전" : "개인전"} 유지 · 같은 단계와 비슷한 시간의 게임부터 보여드려요.`
                : "전체 라이브러리를 검색하고, 필요하면 현재 행사 조건에 맞는 게임만 골라보세요."}</span></div>
            <button type="button" onClick={() => setPickerOpen(false)} aria-label="게임 검색 닫기">×</button>
          </div>
          <div className={styles.modalTools}>
            <input autoFocus value={gameQuery} onChange={(event) => setGameQuery(event.target.value)} placeholder="게임 이름 또는 설명으로 검색" aria-label="게임 검색" />
          </div>
          <div className={styles.modalFilters}>
            <div className={styles.matchingControl}>
              <div><strong>행사 조건 맞춤</strong><span>{input.people}명 · {input.mode === "both" ? "팀·개인 혼합" : input.mode === "team" ? "팀전" : "개인전"}</span></div>
              <button disabled={Boolean(slot)} className={slot || onlyMatchingGames ? styles.matchSwitchActive : ""} type="button" role="switch" aria-checked={Boolean(slot) || onlyMatchingGames} aria-label="행사 조건에 맞는 게임만 보기" onClick={() => setOnlyMatchingGames((current) => !current)}><i aria-hidden="true" /></button>
            </div>
            <div className={styles.phaseFilters} aria-label="게임 단계 필터">
              {(["all", "opening", "icebreak", "main", "finale"] as const).map((phase) => <button className={selectedPhase === phase ? styles.filterActive : ""} key={phase} type="button" onClick={() => setSelectedPhase(phase)}>{phase === "all" ? "전체 단계" : phaseLabels[phase]}</button>)}
            </div>
          </div>
          <p className={styles.modalCount}>{slot ? "교체" : "추가"} 가능한 게임 {addableGames.length}개{onlyMatchingGames && " · 현재 행사 조건 기준"}</p>
          {addableGames.length ? <div className={styles.modalList}>{addableGames.map((game) => <article key={game.id}><div><span>{phaseLabels[game.phase]}</span>{game.source === "custom" && <b>내 게임</b>}</div><h3>{game.name}</h3><p>{game.description}</p><small>{game.duration}분 · {game.mode === "both" ? "팀·개인 가능" : game.mode === "team" ? "팀전" : "개인전"}</small><button type="button" onClick={() => addGame(game)}>{slot ? "이 게임으로 교체" : "큐시트에 추가"}</button></article>)}</div> : <div className={styles.modalEmpty}><strong>검색 조건에 맞는 게임이 없어요.</strong><span>검색어 또는 필터를 바꿔 다시 찾아보세요.</span><button type="button" onClick={() => { setGameQuery(""); setOnlyMatchingGames(false); setSelectedPhase("all"); }}>필터 초기화</button></div>}
        </section>
      </div>, document.body)}

      <section className={styles.savePanel}>
        <div><label htmlFor="cue-name">행사 플랜 이름</label><input maxLength={100} id="cue-name" value={name} onChange={(event) => { setName(event.target.value); }} /></div>
        <button onClick={save} disabled={!valid || !cue.length || !name.trim() || Boolean(savedId) || saving}>{savedId ? "저장 완료" : saving ? "저장 중…" : existing ? "변경사항 저장" : "행사 플랜 저장"}</button>
        {saveError && <p role="alert">{saveError}</p>}
        {savedId && <p className={styles.savedMessage}>{saveMessage} <Link href={`/cuesheets/${savedId}`}>행사 열기</Link>　<Link href={`/play/${savedId}`}>지금 진행 시작 →</Link></p>}
      </section>

      <section className={styles.actions}>
        <Link className={styles.secondary} href="/games">게임 더 둘러보기</Link>
        <Link className={styles.secondary} href="/cuesheets">저장한 행사</Link>
        <Link className={styles.primary} href="/create">{draft && !savedId ? "행사 조건 수정" : "행사 만들기"}</Link>
      </section>
    </>
  );
}
