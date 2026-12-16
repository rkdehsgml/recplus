"use client";

import QuestionPicker from "@/app/ui/question-picker";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState } from "react";
import { GameCover, useLibraryQuery, Icon } from "../../game-ui";
import { gameItemsFor } from "@/lib/game-catalog";
import { addedItemsFor } from "@/lib/item-packs";
import { archetypeLabels, type GameItem } from "@/lib/game-types";
import { useGameCatalog } from "@/lib/use-game-catalog";
import { useCustomGames } from "@/lib/use-custom-games";
import { useItemPacks } from "@/lib/use-item-packs";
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
  const [error,setError] = useState("");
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
        <button disabled={!loaded || !catalogReady || !customReady} onClick={() => setPicking(true)}>문항 선택</button>
        {error && <p role="alert">{error}</p>}
      </div>}
      {picking && <QuestionPicker name={game.name} items={items} close={() => setPicking(false)} apply={ids => {
        const params = new URLSearchParams({game: game.id});
        if (ids) {
          try {
            const token = crypto.randomUUID();
            sessionStorage.setItem("recplus.pick." + token,JSON.stringify({game:game.id,ids}));
            params.set("pick",token);
          } catch {
            setError("선택을 전달할 수 없어요. 행사 플랜에서 다시 선택해주세요.");
            setPicking(false);
            return;
          }
        }
        router.push("/create?" + params);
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
