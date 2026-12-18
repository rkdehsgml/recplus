"use client";

/**
 * [화면 하단 임시 행사 바구니 플로팅 바 & '＋ 담기' 버튼]
 * - 게임 탐색 중 언제든 큐시트 초안에 게임을 담거나 이어서 준비할 수 있게 도와줍니다.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { placeLabels, type GameDefinition, type Place } from "@/lib/games/game-types";
import { resumePath, useEventDraft } from "./event-draft";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import styles from "./event-basket.module.css";

export function BasketButton({ game }: { game: GameDefinition }) {
  const { draft, owner, add, remove } = useEventDraft();
  const included = draft?.slots.some(slot => slot.id === game.id) ?? false;
  return <button type="button" className={styles.add} disabled={!owner} aria-pressed={included}
    aria-label={game.name + (included ? " 행사에서 빼기" : " 행사에 담기")}
    onClick={() => included ? remove(game.id) : add(game)}>
    {included ? "✓ 담김" : "＋ 담기"}
  </button>;
}

export function DraftBar() {
  const { draft, failed, statusLabel, update } = useEventDraft();
  return <div className={styles.bar}>
    <span>{failed ? "임시저장 실패" : draft ? statusLabel : "입력하면 자동 임시저장"}</span>
    <Link href="/games">게임 둘러보기 ↗</Link>
    {draft && <button type="button" onClick={() => {
      if (window.confirm("작성 중인 행사와 담은 게임을 비우고 새로 시작할까요?")) update(null);
    }}>새로 시작</button>}
  </div>;
}

export default function EventBasket() {
  const { draft, remove, update, failed, statusLabel } = useEventDraft();
  const path = usePathname();
  const panel = useRef<HTMLDialogElement>(null);
  if (!draft || !(path === "/" || /^\/(games|items|cuesheets|account)(\/|$)/.test(path))) return null;
  const { plan, form, slots } = draft;
  const count = slots.length;
  const place = draft.editingConditions ? form?.place : plan?.input.place ?? form?.place;
  const people = draft.editingConditions ? form?.peopleInput : plan?.input.people ?? form?.peopleInput;
  const href = resumePath(draft);
  return <aside className={styles.dock} aria-label="만들던 행사" key={path}>
    <Link href={href} className={styles.resume}>
      <span className={styles.bird} key={count}><ParrotMascot pose="peek-mc" /></span>
      <span><small>{failed ? "임시저장 실패" : plan?.name || "만들던 행사"}</small>이어서 만들기 ›</span>
    </Link>
    <button type="button" className={styles.count} onClick={() => panel.current?.showModal()} aria-haspopup="dialog">
      <span aria-live="polite">게임 {count}개</span> ⌃
    </button>
    <dialog className={styles.panel} ref={panel} aria-label="만들던 행사 관리">
      <header><strong>{plan?.name || "만들던 행사"}</strong><button onClick={() => panel.current?.close()} aria-label="닫기">×</button></header>
      <p>{place && placeLabels[place as Place]} {people ? people + "명" : ""}{(people || place) ? " · " : ""}{failed ? "저장 공간을 확인하세요. 새로고침하면 사라질 수 있어요." : statusLabel}</p>
      <ul>{slots.map(slot => <li key={slot.id}>
        <span>{slot.name}{slot.selectedItemIds && " · " + slot.selectedItemIds.length + "문항"}</span>
        <button aria-label={slot.name + " 빼기"} onClick={() => remove(slot.id)}>빼기</button>
      </li>)}</ul>
      {!count && <p>게임 찾기에서 원하는 게임을 담아보세요.</p>}
      <Link href={href} className={styles.continue}>이어서 만들기 →</Link>
      <button className={styles.clear} onClick={() => {
        if (window.confirm("임시저장한 행사와 담은 게임을 모두 삭제할까요?")) update(null);
      }}>임시 행사 삭제</button>
    </dialog>
  </aside>;
}
