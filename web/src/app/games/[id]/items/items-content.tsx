"use client";

/**
 * [개별 게임 전체 문항 미리보기 및 행사 문항 선택 화면 (`/games/[id]/items`)]
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { resumePath, useEventDraft } from "@/components/layout/event-draft";
import QuestionPicker from "@/components/ui/question-picker";
import { gameItemsFor } from "@/lib/games/game-catalog";
import { archetypeLabels, type GameItem } from "@/lib/games/game-types";
import { addedItemsFor } from "@/lib/games/item-packs";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { useItemPacks } from "@/lib/games/use-item-packs";
import { GameCover, useLibraryQuery, Icon } from "../../game-ui";
import styles from "./page.module.css";

function ItemAnswer({ item }: { item: GameItem }) {
  const [visible, setVisible] = useState(false);

  if (item.kind !== "quiz" || !item.answer) return null;

  return (
    <button
      className={`${styles.answerButton} ${visible ? styles.answerVisible : ""}`}
      type="button"
      aria-pressed={visible}
      onClick={() => setVisible((current) => !current)}
    >
      <span>{visible ? `정답 · ${item.answer}` : "정답"}</span>
      <small>{visible ? "다시 가리기" : "클릭해서 확인"}</small>
    </button>
  );
}

export default function ItemPackContent({ id }: { id: string }) {
  const router = useRouter();
  const [picking,setPicking] = useState(false);
  const { add, owner } = useEventDraft();
  const libraryQuery = useLibraryQuery();
  const { games: catalog, loaded: catalogReady, failed } = useGameCatalog();
  const { games: customGames, loaded: customReady } = useCustomGames();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const { packs, loaded } = useItemPacks();

  const game = useMemo(
    () => customGames.find((item) => item.id === id) ?? catalog.find((item) => item.id === id) ?? null,
    [catalog, customGames, id],
  );
  const items = useMemo(() => {
    if (!game) return [];
    return [...gameItemsFor(game), ...addedItemsFor(game, packs)];
  }, [game, packs]);

  if (!game && (!catalogReady || failed)) return <main className={styles.state} role="status">{failed ? "문항을 불러오지 못했어요. 연결을 확인해주세요." : "문항을 불러오는 중…"}</main>;
  if (!game) return <main className={styles.state}><h1>게임을 찾지 못했어요.</h1><p>게임 라이브러리에서 다시 찾아주세요.</p><Link href={`/games${libraryQuery}`}>게임 라이브러리 보기</Link></main>;

  const needle = query.trim().toLowerCase();
  const results = items.map((item, index) => ({ item, index }))
    .filter(({ item }) => [item.prompt, item.answer, item.hint].some(text => text?.toLowerCase().includes(needle)));

  return (
    <main className={styles.page}>
      <Link className={styles.back} href={`/games/${game.id}${libraryQuery}`}>‹ {game.name}</Link>
      <section className={styles.intro}>
        <div className={styles.cover}><GameCover game={game} sizes="200px"/></div>
        <div>
          <b>{archetypeLabels[game.archetype]} · {items.length}개</b>
          <h1>{game.name} 문항</h1>
          <p>현장에서는 순서가 섞여요. 정답은 눌러서 확인하세요.</p>
        </div>
      </section>
      {items.length > 0 && <div className={styles.pick}>
        <div><strong>행사에 쓸 문항 고르기</strong><p>직접 고르거나 원하는 개수만큼 랜덤으로 뽑아보세요.</p></div>
        <button disabled={!owner || !loaded || !catalogReady || !customReady} onClick={() => setPicking(true)}>문항 선택</button>

      </div>}
      {picking && <QuestionPicker name={game.name} items={items} close={() => setPicking(false)} apply={ids => {
        if (owner) router.push(resumePath(add(game, ids ?? null)));
      }} />}
      <section className={styles.list} aria-label="등록된 문항 목록">
        <div className={styles.toolbar}>
          <label><Icon name="search" /><input type="search" value={query} aria-label="문항 검색" placeholder="문제, 정답, 힌트 검색"
            onChange={e => {setQuery(e.target.value); setLimit(30);}} /></label>
          <span aria-live="polite">{results.length}개</span>
        </div>
        {results.slice(0, limit).map(({ item, index }) => <article key={item.id} className={styles.item}>
          <span className={styles.number}>{index + 1}</span>
          <div className={styles.body}>
            <p>{item.prompt}</p>
            {item.kind === "host-only" && <small>진행자 전용 제시어</small>}
            {item.hint && <small>힌트 · {item.hint}</small>}
          </div>
          <ItemAnswer item={item} />
        </article>)}
        {!results.length && <p className={styles.empty}>{items.length ? "일치하는 문항이 없어요." : "아직 등록된 문항이 없어요."}</p>}
        {limit < results.length && <button className={styles.more} onClick={() => setLimit(limit + 30)}>다음 {Math.min(30,results.length - limit)}개 보기</button>}
      </section>
      <footer className={styles.actions}>
        <Link href={`/games/${game.id}${libraryQuery}`}>게임 상세로</Link>
        <Link href={`/create?game=${encodeURIComponent(game.id)}`}>이 게임으로 행사 준비</Link>
      </footer>
    </main>
  );
}
