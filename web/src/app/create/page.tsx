"use client";

/**
 * [행사 준비 조건 입력 위저드 화면 (`/create`)]
 * - 장소 → 인원 · 진행 방식(팀/개인/혼합) → 목표 시간을 단계별로 입력받아
 *   추천 결과 화면(`/create/result`)으로 연결합니다.
 * - 빠른 선택 버튼 숫자를 바꾸고 싶다면 아래 `peopleOptions`, `timeOptions`를 수정하세요.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { DraftBar } from "@/components/layout/event-basket";
import { resumePath, slotFor, useEventDraft, type Conditions } from "@/components/layout/event-draft";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import { recommendGames, type RecommendationInput } from "@/engine/recommend";
import { gamePeopleLabel, gameTeamLabel } from "@/lib/games/game-discovery";
import { placeLabels, type GameDefinition, type Place } from "@/lib/games/game-types";
import { readSelection } from "@/lib/games/question-selection";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { GameCover } from "@/app/games/game-ui";
import MobileStepFooter from "./mobile-step-footer";
import styles from "./page.module.css";

const places = [
  { id: "room", icon: "🏠", title: "과방 · 강의실", description: "앉아서 할 수 있는 실내 레크" },
  { id: "restaurant", icon: "🍻", title: "술집 · 식당", description: "테이블 중심의 가벼운 진행" },
  { id: "hall", icon: "🎤", title: "강당 · 대형 공간", description: "여럿이 움직이며 즐기는 레크" },
  { id: "bus", icon: "🚌", title: "버스 이동", description: "앉은 자리에서 바로 시작하는 게임" },
  { id: "outdoor", icon: "🌿", title: "야외", description: "움직임이 있는 단체 레크" },
];

const peopleOptions = [8, 20, 40, 80];
const timeOptions = [30, 60, 90, 120];


export default function CreatePage() {
  return <Suspense><CreateRoute /></Suspense>;
}

function CreateRoute() {
  const params = useSearchParams();
  const router = useRouter();
  const basket = useEventDraft();
  const { games, loaded: catalogReady, failed } = useGameCatalog();
  const { games: custom, loaded: customReady } = useCustomGames();
  const ready = basket.owner && catalogReady && customReady;
  const catalog = [...custom, ...games];
  const id = params.get("game");
  const game = catalog.find(item => item.id === id);
  const handled = useRef(false);
  useEffect(() => {
    if (!ready || !game || handled.current) return;
    handled.current = true;
    const token = params.get("pick");
    const draft = basket.add(game, token ? readSelection(token, game.id) : undefined);
    router.replace(resumePath(draft));
  }, [ready, game, params, basket, router]);

  if (!ready || game) return <main className={styles.page}><p role="status">행사를 불러오는 중…</p></main>;
  return <CreateForm games={catalog} failed={failed} />;
}

function CreateForm({ games, failed }: { games: GameDefinition[]; failed: boolean }) {
  const router = useRouter();
  const { draft, current, update, remove } = useEventDraft();
  const slots = draft?.slots ?? [];
  const selected = games.find(game => game.id === slots[0]?.id);
  const range = selected?.profile?.people;
  const teamRange = selected?.profile?.recommendedTeams;
  const initialPeople = Math.max(range?.min ?? 1, Math.min(20, range?.max ?? 20));
  const initialTeams = Math.max(teamRange?.min ?? 2, Math.min(4, teamRange?.max ?? 4));
  const form: Conditions = draft?.form ?? {
    step: 1, place: selected?.places[0] ?? "room", peopleInput: String(initialPeople),
    mode: selected?.mode === "personal" ? "personal" : "team",
    teamCountInput: String(initialTeams), time: 90,
    teamNames: Array.from({ length: initialTeams }, (_, index) => (index + 1) + "조"),
  };
  const { step, place, peopleInput, mode, teamCountInput, teamNames, time } = form;
  const people = Number(peopleInput);
  const teamCount = Number(teamCountInput);
  function change(fields: Partial<Conditions>) {
    update({ ...current(), form: { ...form, ...fields }, editingConditions: true });
  }

  const selectedPlace = places.find((item) => item.id === place)!;
  function goTo(step: number) {
    change({ step });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const next = () => goTo(Math.min(step + 1, 3));
  const previous = () => goTo(Math.max(step - 1, 1));

  function updatePeople(value: string) {
    if (!/^\d*$/.test(value)) return;
    change({ peopleInput: value });
  }

  function selectPeople(value: number) {
    change({ peopleInput: String(value) });
  }

  function updateTeamTotal(value: string) {
    if (!/^\d*$/.test(value)) return;
    const nextTotal = value === "" ? 0 : Number(value);
    if (nextTotal > 12) return;
    change({ teamCountInput: value, teamNames: Array.from({ length: nextTotal }, (_, index) => teamNames[index] || (index + 1) + "조") });
  }

  function updateTeamName(index: number, value: string) {
    change({ teamNames: teamNames.map((name, i) => i === index ? value.slice(0, 20) : name) });
  }

  function createEventPlan() {
    const input: RecommendationInput = {
      place: place as Place, people, mode, targetMinutes: time,
      teams: mode === "personal" ? undefined : teamNames.map((name, i) => ({ id: "team-" + (i + 1), name: name.trim() || (i + 1) + "조" })),
    };
    const next = current();
    const chosen = new Set(slots.map(slot => slot.id));
    const minutes = slots.reduce((sum, slot) => sum + (slot.allocatedDuration ?? games.find(g => g.id === slot.id)?.duration ?? 0), 0);
    const remaining = time - minutes;
    const recommendations = next.plan || remaining < 5 ? [] : recommendGames(
      games.filter(game => !chosen.has(game.id)), { ...input, targetMinutes: remaining }
    );
    const extra = [];
    let budget = remaining;
    for (const game of recommendations) {
      if (game.allocatedDuration > budget) continue;
      extra.push(slotFor(game));
      budget -= game.allocatedDuration;
    }
    const plan = { input, date: next.plan?.date ?? "", name: next.plan?.name ?? placeLabels[input.place] + " " + time + "분 행사 플랜" };
    const chosenSlots = next.plan && next.plan.input.mode !== mode && mode !== "both"
      ? slots.map(slot => ({ ...slot, playMode: undefined })) : slots;
    const result = { ...next, form, plan, editingConditions: false, slots: [...chosenSlots, ...extra] };
    update(result);
    router.push(resumePath(result));
  }

  return (
    <main className={styles.page}>
      <div className={styles.workspace}>
        <aside className={styles.desktopRail} aria-label="행사 준비 단계">
          <div className={styles.railIntro}><p>레크플러스</p><h1>행사 준비</h1><span>모임에 맞춰 게임과 진행 순서를 추천해요.</span></div>
          <nav className={styles.stepNav} aria-label="단계 이동">
            {[{ id: 1, label: "장소", value: selectedPlace.title }, { id: 2, label: "인원·방식", value: `${people}명 · ${mode === "team" ? `${teamCount}조 팀전` : mode === "personal" ? "개인전" : `${teamCount}조 + 개인 이벤트`}` }, { id: 3, label: "진행 시간", value: `${time}분` }].map((item) => <button className={step === item.id ? styles.stepNavActive : ""} type="button" onClick={() => goTo(item.id)} key={item.id}><i>{item.id}</i><span><strong>{item.label}</strong><small>{item.value}</small></span></button>)}
          </nav>
          <div className={styles.railTip}><span className={styles.railMascot} aria-hidden="true"><ParrotMascot pose="sit" /></span><p>플랜은 만든 뒤에도 게임 순서와 시간을 자유롭게 바꿀 수 있어요.</p></div>
        </aside>

        <section className={styles.wizard}>
        <div className={styles.progress} aria-label={`${step} / 3 단계`}>
          {[1, 2, 3].map((item) => <span className={item <= step ? styles.active : ""} key={item} />)}
        </div>

        <DraftBar />
        {failed && <p role="alert">게임 목록을 불러오지 못했어요. 연결 후 새로고침해 주세요.</p>}
        {slots.length > 0 && <details className={styles.basket} open={slots.length === 1}>
          <summary>담은 게임 {slots.length}개 · 목록 보기</summary>
          {slots.map(slot => {
            const game = games.find(g => g.id === slot.id);
            return <div className={styles.selection} key={slot.id}>
              {game && <div><GameCover game={game} sizes="76px" /></div>}
              <span><b>{slot.name}{slot.selectedItemIds && " · " + slot.selectedItemIds.length + "문항"}</b>
                <small>{game ? gamePeopleLabel(game) + " · " + gameTeamLabel(game) : "불러올 수 없는 게임"}</small></span>
              <button onClick={() => remove(slot.id)} aria-label={slot.name + " 빼기"}>×</button>
            </div>;
          })}
        </details>}

        {step === 1 && (
          <div className={styles.step}>
            <p className={styles.stepLabel}>1단계 · 장소</p>
            <h1>어디에서 모이나요?</h1>
            <p className={styles.description}>모임 장소와 가장 가까운 환경을 골라주세요.</p>
            <div className={styles.options}>
              {places.map((item) => (
                <button className={`${styles.option} ${place === item.id ? styles.selected : ""}`} key={item.id} aria-pressed={place === item.id} onClick={() => change({ place: item.id })}>
                  <span className={styles.optionIcon}>{item.icon}</span>
                  <span><strong>{item.title}</strong><small>{item.description}</small></span>
                  <b aria-hidden="true">{place === item.id ? "✓" : ""}</b>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className={styles.step}>
            <p className={styles.stepLabel}>2단계 · 인원과 방식</p>
            <h1>몇 명이 함께하나요?</h1>
            <p className={styles.description}>팀전 사이에 개인전 이벤트를 넣을 계획이라면 혼합 진행을 골라보세요.</p>
            <div className={styles.choiceGroup}>
              <span className={styles.choiceLabel}>참가 인원</span>
              <div className={styles.peopleInput}><input aria-label="참가 인원" type="number" min="0" inputMode="numeric" value={peopleInput} onChange={(event) => updatePeople(event.target.value)} /><span>명</span></div>
              <div className={styles.chips}>{peopleOptions.map((item) => <button className={people === item ? styles.chipSelected : ""} key={item} aria-pressed={people === item} onClick={() => selectPeople(item)}>{item}명</button>)}</div>
            </div>
            <div className={styles.choiceGroup}>
              <span className={styles.choiceLabel}>진행 방식</span>
              <div className={styles.modeCards}>
                <button className={mode === "team" ? styles.modeSelected : ""} aria-pressed={mode === "team"} onClick={() => change({ mode: "team" })}><span>🏆</span><strong>팀전</strong><small>조별 점수로 더 신나게</small><b>{mode === "team" ? "선택됨" : "선택"}</b></button>
                <button className={mode === "personal" ? styles.modeSelected : ""} aria-pressed={mode === "personal"} onClick={() => change({ mode: "personal" })}><span>🙋</span><strong>개인전</strong><small>가볍고 빠르게 진행</small><b>{mode === "personal" ? "선택됨" : "선택"}</b></button>
                <button className={`${styles.modeMixed} ${mode === "both" ? styles.modeSelected : ""}`} aria-pressed={mode === "both"} onClick={() => change({ mode: "both" })}><span>🔀</span><strong>혼합 진행</strong><small>팀전 중간에 개인 이벤트도</small><b>{mode === "both" ? "선택됨" : "선택"}</b></button>
              </div>
            </div>
            {mode !== "personal" && <div className={styles.choiceGroup}>
              <div className={styles.teamHeading}><span className={styles.choiceLabel}>조 구성 · 최대 12조</span><label><input aria-label="조 수" type="number" min="0" max="12" inputMode="numeric" value={teamCountInput} onChange={(event) => updateTeamTotal(event.target.value)} /><span>조</span></label></div>
              <p className={styles.teamHint}>{mode === "both" ? "팀전은 이 조 구성으로 진행하고, 개인전 이벤트는 참가자별로 점수를 기록할 수 있어요." : "기본 조 이름은 지금 바꿀 수 있고, 구성원 배정은 나중에 추가할 수 있어요."}</p>
              <div className={styles.teamNames}>{teamNames.map((name, index) => <label key={index}><span>{index + 1}</span><input value={name} onChange={(event) => updateTeamName(index, event.target.value)} placeholder={`${index + 1}조`} /></label>)}</div>
            </div>}
          </div>
        )}

        {step === 3 && (
          <div className={styles.step}>
            <p className={styles.stepLabel}>3단계 · 진행 시간</p>
            <h1>얼마나 진행할까요?</h1>
            <p className={styles.description}>{draft?.plan ? "기존 게임 순서와 배정 시간은 유지돼요." : slots.length ? "담은 게임을 먼저 넣고 남은 시간에 게임을 추천해요." : "게임별 시간을 자동으로 나눠드릴게요."}</p>
            <div className={styles.timeOptions}>{timeOptions.map((item) => <button className={time === item ? styles.timeSelected : ""} key={item} aria-pressed={time === item} onClick={() => change({ time: item })}>{item}<small>분</small></button>)}</div>
            <div className={styles.selectionPreview}>
              <span>이렇게 만들어드려요</span>
              <strong>{selectedPlace.icon} {selectedPlace.title} · 👥 {people}명 {mode === "team" ? `· 🏆 ${teamCount}조 팀전` : mode === "personal" ? "· 🙋 개인전" : `· 🏆 ${teamCount}조 + 🙋 개인 이벤트`} · ⏱ {time}분</strong>
            </div>
          </div>
        )}
        </section>
      </div>

      <footer className={styles.desktopFooter}>
        {step > 1 ? <button className={styles.backButton} onClick={previous}><span aria-hidden="true">←</span> 이전 단계</button> : <span />}
        {step < 3 ? <button className={styles.primaryButton} onClick={next}>다음 단계 <span aria-hidden="true">→</span></button> : <button className={styles.primaryButton} onClick={createEventPlan}>행사 플랜 만들기 <span aria-hidden="true">→</span></button>}
      </footer>
      <MobileStepFooter className={styles.mobileFooter} currentStep={step} onNext={next} onPrevious={previous} onSubmit={createEventPlan} />
    </main>
  );
}
