"use client";

/**
 * [현장 진행자 메인 콘솔 화면 (`/play/[id]`)]
 *
 * 이 파일의 역할:
 * - 저장된 큐시트를 불러와 타이머 카운트다운, 랜덤 순서 문항 카드, 정답/힌트 공개,
 *   팀전·개인전 실시간 점수판, 참가자 랜덤 추첨, 관객 화면(`Audience`) 연동을 수행합니다.
 * - 모든 조작 상태는 `localStorage`와 클라우드(`play_sessions`)에 자동 백업되어 꺼짐 사고에 대비합니다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MediaFile, useItemMedia } from "@/components/media/item-media";
import buttons from "@/components/ui/brand-button.module.css";
import BrandSelect from "@/components/ui/brand-select";
import { playModeFor } from "@/engine/recommend";
import { publicPrompt } from "@/lib/events/audience";
import { guestPlans, type SavedCueSheet, type SavedCueSheetGame } from "@/lib/events/cuesheets";
import { loadJournal, runEntry, saveEntry } from "@/lib/events/event-journal";
import { loadCloudCueSheet } from "@/lib/events/event-plan-store";
import {
  clearPlaySession,
  loadPlaySession,
  savePlaySession,
  type GameProgress,
  type PersonalScore,
} from "@/lib/events/play-session";
import { clearCloudPlaySession, loadCloudPlaySession, savePlaySessionToCloud } from "@/lib/events/play-session-store";
import { createItemOrders, gameItemsFor, orderedGameItems, type ItemOrderByGame } from "@/lib/games/game-catalog";
import type { GameDefinition } from "@/lib/games/game-types";
import { currentItemsFor, type ItemPacksByGame } from "@/lib/games/item-packs";
import { selectedQuestions } from "@/lib/games/question-selection";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { useItemPacks } from "@/lib/games/use-item-packs";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Audience from "./audience";
import styles from "./page.module.css";

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

function createPersonalScores(people: number): PersonalScore[] {
  return Array.from({ length: people }, (_, index) => ({
    id: `player-${index + 1}`,
    name: `참가자 ${index + 1}`,
    score: 0,
  }));
}

function personalScoresForSession(savedScores: PersonalScore[] | undefined, people: number) {
  const defaults = createPersonalScores(people);
  if (!savedScores?.length) return defaults;

  return defaults.map((player, index) => {
    const saved = savedScores[index];
    return saved ? { ...player, name: saved.name, score: Math.max(0, saved.score) } : player;
  });
}

function playerNumber(player: PersonalScore) {
  return Number(player.id.replace("player-", "")) || 0;
}

function teamNamesForCue(cue: SavedCueSheet) {
  const names = cue.teams?.map((team, index) => team.name.trim() || `${index + 1}조`) ?? [];
  return names.length >= 2 ? names : ["A팀", "B팀"];
}

function teamScoresForSession(savedScores: number[] | undefined, teamCount: number) {
  return Array.from({ length: teamCount }, (_, index) => Math.max(0, savedScores?.[index] ?? 0));
}

/** 저장한 큐시트도 공식 게임의 최신 룰·문항을 쓰되, 진행자가 편집한 순서와 시간은 보존합니다. */
function withCurrentCatalog(cue: SavedCueSheet, officialGames: GameDefinition[], customGames: GameDefinition[], packs: ItemPacksByGame): SavedCueSheet {
  const catalog = [...customGames, ...officialGames];

  return {
    ...cue,
    games: cue.games.map((game): SavedCueSheetGame => {
      const latest = catalog.find((candidate) => candidate.id === game.id) ?? game;

      return {
        ...latest,
        allocatedDuration: game.allocatedDuration,
        reason: game.reason,
        playMode: game.playMode ?? playModeFor(latest, cue.mode),
        planItemId: game.planItemId,
        selectedItemIds: game.selectedItemIds,
        prompts: game.selectedItemIds ? [] : latest.prompts,
        items: selectedQuestions(currentItemsFor(latest, packs, catalog), game.selectedItemIds),
      };
    }),
  };
}

export default function PlayContent({ id }: { id: string }) {
  const { games: catalog, loaded: catalogReady } = useGameCatalog();
  const { games: customGames } = useCustomGames();
  const { packs, loaded:packsReady } = useItemPacks();
  const catalogRef = useRef(catalog);
  const customGamesRef = useRef(customGames);
  const packsRef = useRef(packs);
  const lastCloudSaveRef = useRef(0);
  const router = useRouter();
  const [runKey,setRunKey] = useState("");
  const [finishing,setFinishing] = useState(false);
  const [finishError,setFinishError] = useState("");
  const [closing,setClosing] = useState(false);
  const [outcome,setOutcome] = useState<GameProgress>("pending");
  const syncRef = useRef<Promise<unknown>>(Promise.resolve());
  const [cue, setCue] = useState<SavedCueSheet | null>();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [scores, setScores] = useState([0, 0]);
  const [personalScores, setPersonalScores] = useState<PersonalScore[]>([]);
  const [drawnPlayerIds, setDrawnPlayerIds] = useState<string[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState("player-1");
  const [editingNames, setEditingNames] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [itemOrders, setItemOrders] = useState<ItemOrderByGame>({});
  const [answerVisible, setAnswerVisible] = useState(false);
  const [gameProgress, setGameProgress] = useState<GameProgress[]>([]);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);

  useEffect(() => {
    catalogRef.current = catalog;
    customGamesRef.current = customGames;
    packsRef.current = packs;
  }, [catalog, customGames, packs]);

  useEffect(() => {
    if (!catalogReady || !packsReady) return;
    let active = true;
    let generation = 0;

    function loadPlan(stored: SavedCueSheet | null | undefined, restoredSession = loadPlaySession(id)) {
      if (!active) return;
      const session = restoredSession;
      const snapshot = session?.snapshot;
      const saved = !stored ? null : snapshot && snapshot.id===id && snapshot.ownerId===stored.ownerId
        ? snapshot : withCurrentCatalog(stored, catalogRef.current, customGamesRef.current, packsRef.current);
      setRunKey(session?.runKey ?? window.crypto.randomUUID());

      setCue(saved);
      if (!saved || !saved.games.length) return;

      const currentGameIndex = Math.min(Math.max(session?.currentIndex ?? 0, 0), saved.games.length - 1);
      const currentGame = saved.games[currentGameIndex];
      const maxSeconds = currentGame.allocatedDuration * 60;

      setCurrentIndex(currentGameIndex);
      setSecondsLeft(Math.min(Math.max(session?.secondsLeft ?? maxSeconds, 0), maxSeconds));
      setPromptIndex(Math.min(Math.max(session?.promptIndex ?? 0, 0), Math.max(gameItemsFor(currentGame).length - 1, 0)));
      setScores(teamScoresForSession(session?.scores, teamNamesForCue(saved).length));
      setPersonalScores(personalScoresForSession(session?.personalScores, saved.people));
      setDrawnPlayerIds(Array.isArray(session?.drawnPlayerIds) ? [...new Set(session.drawnPlayerIds.filter(id => typeof id === "string"))] : []);
      setGameProgress(saved.games.map((_, index) => session?.gameProgress[index] ?? "pending"));
      setItemOrders(createItemOrders(saved.games, session?.itemOrders));
      setRestoredAt(session?.updatedAt ?? null);
    }

    if (!isSupabaseConfigured()) {
      window.queueMicrotask(() => loadPlan(guestPlans().find(c=>c.id===id)));
      return () => {
        active = false;
      };
    }

    const supabase = createSupabaseBrowserClient();

    async function loadPlanForCurrentUser() {
      const request = ++generation;
      const { data, error } = await supabase.auth.getUser();
      if (!active || request !== generation) return;
      const local = guestPlans().find(c=>c.id===id);

      if (error || !data.user) {
        loadPlan(local);
        return;
      }

      const [cloud, cloudSession] = await Promise.all([loadCloudCueSheet(id), loadCloudPlaySession(id)]);
      if (request !== generation) return;
      const localSession = loadPlaySession(id);
      const newestSession = cloudSession && (!localSession || cloudSession.updatedAt > localSession.updatedAt) ? cloudSession : localSession;
      loadPlan(cloud ?? local, newestSession);
    }

    void loadPlanForCurrentUser();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      if (!session?.user) {
        generation++;
        loadPlan(guestPlans().find(c=>c.id===id));
        return;
      }
      void loadPlanForCurrentUser();
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [id,catalogReady,packsReady]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((current) => {
        if (current <= 1) {
          setRunning(false);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!cue || closing || !runKey) return;
    const state = { snapshot:cue, runKey, currentIndex, secondsLeft, promptIndex, scores, personalScores, drawnPlayerIds, gameProgress, itemOrders };
    let saved;
    try { saved = savePlaySession(id,state); }
    catch {
      saved = {...state,updatedAt:new Date().toISOString()};
      const timer = window.setTimeout(()=>setFinishError("기기 저장 공간이 부족해 이어서 진행이 어려울 수 있어요."),0);
      if (!cue.ownerId) return ()=>window.clearTimeout(timer);
    }
    if (!saved || !isSupabaseConfigured() || !cue.ownerId) return;

    const elapsed = Date.now() - lastCloudSaveRef.current;
    const delay = Math.max(0, 5000 - elapsed);
    const timer = window.setTimeout(() => {
      lastCloudSaveRef.current = Date.now();
      syncRef.current = syncRef.current.then(()=>savePlaySessionToCloud(id,saved)).catch(()=>undefined);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [cue, closing, runKey, currentIndex, secondsLeft, promptIndex, scores, personalScores, drawnPlayerIds, gameProgress, itemOrders, id]);

  const currentCue = cue;
  const game = currentCue?.games[currentIndex];
  const orderedItems = useMemo(() => game ? orderedGameItems(game, itemOrders[game.id]) : [], [game, itemOrders]);
  const progress = useMemo(() => currentCue?.games.length ? ((currentIndex + 1) / currentCue.games.length) * 100 : 0, [currentCue, currentIndex]);
  const teamNames = currentCue && game?.playMode === "team" ? teamNamesForCue(currentCue) : [];
  const teamScores = teamNames.map((_, index) => scores[index] ?? 0);

  function goTo(index: number) {
    if (!currentCue || index < 0 || index >= currentCue.games.length) return;
    setCurrentIndex(index);
    setSecondsLeft(currentCue.games[index].allocatedDuration * 60);
    setRunning(false);
    setPromptIndex(0);
    setAnswerVisible(false);
    setHintFor("");
  }

  function updateCurrentGameProgress(progress: GameProgress) {
    setGameProgress((current) => current.map((value, index) => index === currentIndex ? progress : value));
  }

  function moveToNext(progress: GameProgress) {
    if (!currentCue) return;
    updateCurrentGameProgress(progress);
    goTo(currentIndex + 1);
  }

  function openFinish() {
    setRunning(false);
    setOutcome(gameProgress[currentIndex] ?? "pending");
    setFinishing(true);
  }

  async function finishSession() {
    if (!currentCue || closing) return;
    setClosing(true);
    setFinishError("");
    try {
      const progress = gameProgress.map((value,index)=> index===currentIndex ? outcome : value);
      const results = currentCue.games.some(g=>g.playMode==="team")
        ? teamNamesForCue(currentCue).map((name,i)=>({name,score:scores[i]??0})) : [];
      if (currentCue.games.some(g=>g.playMode==="personal")) {
        results.push(...personalScores.filter(p=>p.score>0).map(p=>({name:p.name,score:p.score})));
      }
      const book = await loadJournal(currentCue);
      if (!book.entries.some(entry=>entry.key===runKey)) {
        await saveEntry(currentCue, runEntry(currentCue,progress,results,runKey),book.local);
      }
      await syncRef.current;
      if (currentCue.ownerId && await clearCloudPlaySession(id)==="failed") {
        throw Error("기록은 남겼지만 진행 상태를 정리하지 못했어요. 다시 시도해 주세요.");
      }
      clearPlaySession(id);
      router.replace("/cuesheets/"+id+"?tab=records");
    } catch(e) {
      setFinishError(e instanceof Error?e.message:"종료 기록을 남기지 못했어요.");
      setClosing(false);
    }
  }

  function restartSession() {
    if (!currentCue || !window.confirm("진행 기록, 점수, 추첨 기록을 지우고 처음부터 시작할까요?")) return;

    clearPlaySession(id);
    setRunKey(window.crypto.randomUUID());
    setCurrentIndex(0);
    setSecondsLeft((currentCue.games[0]?.allocatedDuration ?? 0) * 60);
    setPromptIndex(0);
    setItemOrders(createItemOrders(currentCue.games));
    setAnswerVisible(false);
    setHintFor("");
    setScores(teamScoresForSession(undefined, teamNamesForCue(currentCue).length));
    setPersonalScores(createPersonalScores(currentCue.people));
    setDrawnPlayerIds([]);
    setSelectedPlayerId("player-1");
    setEditingNames(false);
    setGameProgress(currentCue.games.map(() => "pending"));
    setRunning(false);
    setRestoredAt(null);
  }

  function resetTimer() {
    if (!game) return;
    setRunning(false);
    setSecondsLeft(game.allocatedDuration * 60);
  }

  function toggleTimer() {
    if (!game) return;
    if (running) {
      setRunning(false);
      return;
    }
    if (secondsLeft === 0) setSecondsLeft(game.allocatedDuration * 60);
    setRestoredAt(null);
    setRunning(true);
  }

  function score(team: number, amount: number) {
    setScores((current) => current.map((value, index) => index === team ? Math.max(0, value + amount) : value));
  }

  function scorePlayer(amount: number) {
    setPersonalScores((current) => current.map((player) => player.id === selectedPlayerId
      ? { ...player, score: Math.max(0, player.score + amount) }
      : player));
  }

  function renamePlayer(id: string, name: string) {
    setPersonalScores((current) => current.map((player) => player.id === id ? { ...player, name: name.slice(0, 20) } : player));
  }

  function nextItem() {
    if (orderedItems.length < 2) return;
    setPromptIndex((index) => (index + 1) % orderedItems.length);
    setAnswerVisible(false);
    setHintFor("");
  }

  const item = orderedItems[promptIndex];
  const media = useItemMedia(game?.source === "official" ? item?.id : undefined);
  const [hintFor, setHintFor] = useState("");
  const hintVisible = Boolean(item && hintFor === item.id);
  const stage = answerVisible ? "answer" : hintVisible ? "hint" : "question";
  const files = media?.rows.filter(row => row.stage === stage) ?? [];
  const hasHint = media?.rows.some(row => row.stage === "hint");
  const hasAnswer = media?.rows.some(row => row.stage === "answer");

  if (currentCue === undefined) return <main className={styles.state}>진행 화면을 준비하고 있어요…</main>;
  if (!currentCue || !game) return <main className={styles.state}><h1>큐시트를 찾지 못했어요.</h1><p>이 기기에 저장한 행사인지, 로그인한 계정의 행사인지 확인해주세요.</p><Link href="/cuesheets">저장한 큐시트 보기</Link></main>;

  const lastWinner = personalScores.find(player => player.id === drawnPlayerIds.at(-1));
  const winnerName = lastWinner && (lastWinner.name.trim() || `참가자 ${playerNumber(lastWinner)}`);
  const drawn = new Set(drawnPlayerIds);
  const eligible = personalScores.filter(player => !drawn.has(player.id));

  function drawWinner() {
    if (!eligible.length) return;
    const winner = eligible[Math.floor(Math.random() * eligible.length)];
    setDrawnPlayerIds(previous => previous.includes(winner.id) ? previous : [...previous, winner.id]);
  }
  const completedCount = gameProgress.filter((progress) => progress === "completed").length;
  const skippedCount = gameProgress.filter((progress) => progress === "skipped").length;
  const selectedPlayer = personalScores.find((player) => player.id === selectedPlayerId) ?? personalScores[0];
  const leadingPlayers = [...personalScores]
    .sort((left, right) => right.score - left.score || playerNumber(left) - playerNumber(right))
    .slice(0, 5);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><Link href={`/cuesheets/${id}`}>← 나가기</Link><span>{currentCue.name}</span></div>
        <div className={styles.headerActions}>
          <span>{currentIndex + 1} / {currentCue.games.length}</span>
          <button onClick={restartSession}>처음부터</button>
          <button onClick={openFinish}>행사 종료</button>
        </div>
      </header>
      <div className={styles.progress}><i style={{ width: `${progress}%` }} /></div>

      <Audience
        game={game.name}
        rules={game.ruleSteps}
        winner={winnerName}
        position={`${currentIndex + 1} / ${currentCue.games.length}`}
        time={formatTime(secondsLeft)}
        prompt={publicPrompt(item)}
        images={publicPrompt(item) && !answerVisible ? files.filter(row => row.kind === "image") : []}
        scores={game.playMode === "team"
          ? teamNames.map((name, index) => ({ name, score: teamScores[index] }))
          : leadingPlayers.map(({ name, score }) => ({ name, score }))}
      />

      {finishError && !finishing && <p role="alert">{finishError}</p>}
      {restoredAt && <p className={styles.restoreNotice}>저장한 진행 상태를 불러왔어요. 타이머는 안전하게 일시정지해뒀어요.</p>}

      <section className={styles.stage}>
        <div className={styles.gameInfo}><span>CURRENT GAME · {game.allocatedDuration}분</span><h1>{game.name}</h1><p>{game.description}</p></div>
        <div className={`${styles.timer} ${secondsLeft === 0 ? styles.timerDone : ""}`}>
          <span>남은 시간</span><strong>{formatTime(secondsLeft)}</strong>
          <div><button onClick={toggleTimer}>{running ? "일시정지" : secondsLeft === 0 ? "다시 시작" : "시작"}</button><button onClick={resetTimer}>초기화</button></div>
        </div>
      </section>

      <section className={styles.console}>
        <article className={styles.script}><span>진행 멘트</span><blockquote>“{game.hostScript}”</blockquote></article>
        <article className={styles.rules}><span>진행 순서</span><ol>{game.ruleSteps.map((step, index) => <li key={`${step}-${index}`}>{step}</li>)}</ol></article>
        <article className={styles.draw}>
          <h2>경품 추첨</h2>
          <p>참가자 {personalScores.length}명 중 남은 후보 {eligible.length}명</p>
          <strong aria-live="polite">{winnerName ? `${drawnPlayerIds.length}번째 당첨 · ${winnerName}` : "첫 당첨자를 뽑아주세요."}</strong>
          <button type="button" className={buttons.primary} onClick={drawWinner} disabled={!eligible.length}>
            {!eligible.length ? "추첨 완료" : winnerName ? "다음 당첨자 뽑기" : "한 명 뽑기"}
          </button>
          {drawnPlayerIds.length > 1 && <details><summary>당첨 기록</summary><ol>{drawnPlayerIds.map(id => {
            const player = personalScores.find(person => person.id === id);
            return player && <li key={id}>{player.name.trim() || `참가자 ${playerNumber(player)}`}</li>;
          })}</ol></details>}
        </article>
        {game.selectedItemIds && orderedItems.length < game.selectedItemIds.length && <p role="status">선택한 문항 중 {game.selectedItemIds.length - orderedItems.length}개를 찾을 수 없어 제외했어요. 행사 편집에서 다시 선택할 수 있어요.</p>}
        {item && <article className={styles.prompt}>
          <span>{item.kind === "host-only" ? "MC 전용 제시어" : item.kind === "quiz" ? "문제 카드" : "질문 카드"}</span>
          {item.kind === "host-only" && <p className={styles.hostOnly}>참가자에게 보이지 않게 진행자만 확인하세요.</p>}
          <strong>{item.prompt}</strong>
          {media?.failed && <small>미디어 연결을 확인할 수 없어요.</small>}
          {!finishing && files.map(file => <MediaFile key={item.id + stage + file.object_path} media={file} />)}
          {hasHint && !answerVisible && <button onClick={() => setHintFor(hintVisible ? "" : item.id)}>{hintVisible ? "문제로 돌아가기" : "힌트 보기"}</button>}
          {((item.kind === "quiz" && item.answer) || hasAnswer) && (answerVisible
            ? <>{item.answer && <p className={styles.answer}>정답 <b>{item.answer}</b></p>}
              <button onClick={() => setAnswerVisible(false)}>정답 닫기</button></>
            : <button className={styles.revealAnswer} onClick={() => setAnswerVisible(true)}>정답 확인</button>)}
          {orderedItems.length > 1 && <button onClick={nextItem}>다음 카드 →</button>}
        </article>}
        {game.playMode === "team" && <article className={styles.scoreboard}><span>팀 점수판</span><div>{teamScores.map((value, team) => <div key={team}><b>{teamNames[team]}</b><strong>{value}</strong><nav><button onClick={() => score(team, -10)}>−10</button><button onClick={() => score(team, 10)}>＋10</button></nav></div>)}</div></article>}
        {game.playMode === "personal" && selectedPlayer && <article className={styles.personalScoreboard}>
          <div className={styles.personalScoreHeading}><span>개인 점수판</span><button onClick={() => setEditingNames((current) => !current)}>{editingNames ? "이름 편집 완료" : "이름 편집"}</button></div>
          <div className={styles.personalScoreControl}>
            <label>
              <span className={styles.srOnly}>점수를 기록할 참가자</span>
              <BrandSelect aria-label="점수를 기록할 참가자" value={selectedPlayer.id} onValueChange={setSelectedPlayerId} options={personalScores.map((player) => ({ value: player.id, label: player.name.trim() || player.id.replace("player-", "참가자 ") }))} variant="dark" />
            </label>
            <strong>{selectedPlayer.score}<small>점</small></strong>
            <nav><button onClick={() => scorePlayer(-10)}>−10</button><button onClick={() => scorePlayer(10)}>＋10</button></nav>
          </div>
          <ol className={styles.leaderboard}>{leadingPlayers.map((player, index) => <li key={player.id}><span>{index + 1}</span><b>{player.name.trim() || player.id.replace("player-", "참가자 ")}</b><strong>{player.score}점</strong></li>)}</ol>
          {editingNames && <div className={styles.nameEditor}><p>진행 중에도 이름을 바꿀 수 있어요.</p><div>{personalScores.map((player) => <label key={player.id}><span>{player.id.replace("player-", "참가자 ")}</span><input value={player.name} onChange={(event) => renamePlayer(player.id, event.target.value)} placeholder={player.id.replace("player-", "참가자 ")} /></label>)}</div></div>}
        </article>}
        <article className={styles.sessionStatus}><span>진행 현황</span><strong>완료 {completedCount} · 건너뜀 {skippedCount}</strong><p>{gameProgress[currentIndex] === "skipped" ? "이 게임은 건너뛴 상태예요." : gameProgress[currentIndex] === "completed" ? "완료한 게임이에요. 필요하면 다시 진행할 수 있어요." : "끝나면 다음 게임으로 넘어가세요."}</p></article>
      </section>

      {finishing && <dialog className={styles.finish} ref={node=>{if(node && !node.open)node.showModal();}} onCancel={e=>{e.preventDefault();if(!closing)setFinishing(false);}}>
        <h2>이번 행사를 마칠까요?</h2>
        <p>현재 게임 ‘{game.name}’의 결과를 선택하세요. 남은 게임은 미진행으로 기록됩니다.</p>
        <select aria-label="현재 게임 결과" value={outcome} disabled={closing} onChange={e=>setOutcome(e.target.value as GameProgress)}>
          <option value="pending">미진행</option><option value="completed">완료</option><option value="skipped">건너뜀</option>
        </select>
        {finishError && <p role="alert">{finishError}</p>}
        <div><button disabled={closing} onClick={()=>setFinishing(false)}>취소</button>
          <button disabled={closing} onClick={finishSession}>{closing?"저장 중…":"기록 저장하고 종료"}</button></div>
      </dialog>}
      <footer className={styles.controls}>
        <button onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0}>← 이전 게임</button>
        <div><span>현재 게임</span><strong>{game.name}</strong></div>
        {currentIndex === currentCue.games.length - 1 ? <button className={styles.next} onClick={openFinish}>진행 마치기</button> : <div className={styles.nextActions}><button className={styles.skip} onClick={() => moveToNext("skipped")}>건너뛰기</button><button className={styles.next} onClick={() => moveToNext("completed")}>다음 게임 →</button></div>}
      </footer>
    </main>
  );
}
