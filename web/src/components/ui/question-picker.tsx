"use client";

/**
 * [게임별 출제 문항 직접 선택 / 랜덤 추첨 모달]
 * - 큐시트 편집이나 게임 상세에서 사용할 문항만 골라내거나 N개 랜덤 추첨할 때 열립니다.
 */
import { useEffect, useRef, useState } from "react";
import type { GameItem } from "@/lib/games/game-types";
import { drawQuestions, selectedQuestions } from "@/lib/games/question-selection";
import s from "./question-picker.module.css";

type Props = {
  name: string;
  items: GameItem[];
  ids?: string[];
  apply: (ids?: string[]) => void;
  close: () => void;
};

export default function QuestionPicker({ name, items, ids, apply, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen,setChosen] = useState(() => new Set(ids ? selectedQuestions(items,ids).map(i => i.id) : []));
  const [query,setQuery] = useState("");
  const [only,setOnly] = useState(false);
  const [count,setCount] = useState(String(Math.min(15, items.length)));
  const [answers,setAnswers] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const matches = items.filter(item => [item.prompt,item.answer,item.hint].some(v => v?.toLowerCase().includes(query.trim().toLowerCase())));
  const valid = Number.isInteger(+count) && +count > 0 && +count <= matches.length;
  const shown = only ? matches.filter(item => chosen.has(item.id)) : matches;
  function pick(n: number) {
    setChosen(new Set(drawQuestions(matches.map(i => i.id),n)));
    setOnly(true);
  }
  return <dialog className={s.picker} ref={dialog} aria-label={name + " 문항 선택"} onCancel={close}>
    <header><strong>{name}</strong><button type="button" onClick={close} aria-label="선택 취소">✕</button></header>
    <div className={s.fields}>
      <input type="search" placeholder="문제 · 정답 · 힌트 검색" aria-label="문항 검색" value={query} onChange={e => setQuery(e.target.value)} />
      <div>
        <span>검색 결과 {matches.length}개 중</span>
        <input type="number" min={1} max={matches.length} value={count} aria-label="랜덤 문항 수" onChange={e => setCount(e.target.value)} />
        <button type="button" disabled={!valid} onClick={() => pick(+count)}>{valid ? count + "개 랜덤 선택" : "랜덤 선택"}</button>
      </div>
      <small>{valid ? "랜덤 선택 시 기존 선택을 새로 뽑은 문항으로 교체해요." : matches.length ? "1부터 " + matches.length + "까지 정수를 입력하세요." : "검색어를 바꿔보세요."}</small>
      <div>
        <button type="button" aria-pressed={only} onClick={() => setOnly(!only)}>선택만 보기</button>
        <button type="button" aria-pressed={answers} onClick={() => setAnswers(!answers)}>정답 표시</button>
        <button type="button" onClick={() => {setChosen(new Set());setOnly(false);}}>선택 해제</button>
      </div>
    </div>
    <section className={s.rows}>
      {shown.map(item => <button key={item.id} type="button" aria-pressed={chosen.has(item.id)} onClick={() => {
        const next = new Set(chosen);
        if (!next.delete(item.id)) next.add(item.id);
        setChosen(next);
      }}><i aria-hidden>{chosen.has(item.id) ? "✓" : ""}</i><span>{item.prompt}{answers && item.answer && <small>정답 · {item.answer}</small>}</span></button>)}
      {!shown.length && <p>{only ? "선택만 보기를 해제해 다른 문항을 찾아보세요." : "일치하는 문항이 없어요."}</p>}
    </section>
    <footer><span aria-live="polite">{chosen.size} / {items.length}개</span>
      <button type="button" onClick={() => apply()}>전체 사용</button>
      <button type="button" disabled={!chosen.size} onClick={() => apply([...chosen])}>선택 적용</button>
    </footer>
  </dialog>;
}
