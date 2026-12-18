"use client";

/**
 * [게임 라이브러리 탐색 · 다중 필터 목록 화면 (`/games`)]
 * - 상황, 예능 시리즈, 출처, 인원, 소요시간, 유행 시기, 검색어로 공식 게임과 내 게임을 필터링합니다.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BasketButton } from "@/components/layout/event-basket";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import buttons from "@/components/ui/brand-button.module.css";
import BrandSelect from "@/components/ui/brand-select";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { deleteCustomGameFromCloud } from "@/lib/games/custom-game-store";
import { deleteCustomGame } from "@/lib/games/custom-games";
import { editorialFor, matchesPeriod } from "@/lib/games/editorial";
import { fitsEventContext, gameContextLabel } from "@/lib/games/game-discovery";
import { addedTime } from "@/lib/games/game-history";
import { difficultyLabels, phaseLabels, placeLabels, places, archetypeLabels, archetypes, eventContexts, gameOriginFor, gameOriginLabels, gameOrigins, gameSeries, gameSeriesFor, gameSeriesLabels, type EventContext, type GameDefinition } from "@/lib/games/game-types";
import { addedItemsFor } from "@/lib/games/item-packs";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { useItemPacks } from "@/lib/games/use-item-packs";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { GameActions, GameByline, GameCover, useLibraryQuery, GameDates, GameFacts, Icon } from "./game-ui";
import styles from "./page.module.css";

const contextFilters: { value: "all" | EventContext; label: string }[] = [{ value: "all", label: "모든 상황" }, ...eventContexts.map((context) => ({ value: context, label: gameContextLabel(context) }))];

type PeopleFilter = "all" | "small" | "medium" | "large";
type TimeFilter = "all" | "quick" | "standard" | "long";
type QuickFilter = "all" | "no-prep" | "high-energy" | "easy";
const sortOptions = [
  { value: "recommended", label: "추천순" }, { value: "newest", label: "최근 등록순" },
  { value: "shortest", label: "짧은 시간순" }, { value: "largest", label: "많은 인원순" },
] as const;
const histories = [
  { value: "all", label: "전체 기록" }, { value: "trend", label: "유행 기록 있음" },
  { value: "aired", label: "방송 연도 확인" }, { value: "2000", label: "2000년대" },
  { value: "2010", label: "2010년대" }, { value: "2020", label: "2020년대" },
] as const;
type SortOption = typeof sortOptions[number]["value"];

function choice<T extends string>(values: readonly T[], value: string | null, fallback: T | "all" = "all") {
  return values.find(item => item === value) ?? fallback;
}

function updateParams(changes: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (!value || (key !== "q" && key !== "group" && ["all", "recommended"].includes(value))) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  window.history.replaceState(null, "", url.pathname + url.search);
}

function matchesSearch(game: GameDefinition, query: string) {
  const guide = editorialFor(game);
  const text = [
    game.name, game.description, guide.fit, ...game.ruleSteps, archetypeLabels[game.archetype], phaseLabels[game.phase],
    gameOriginLabels[gameOriginFor(game)], ...gameSeriesFor(game).map(item => gameSeriesLabels[item]),
    ...game.places.map(place => placeLabels[place]), ...game.profile?.preparations ?? [],
    ...game.profile?.contexts.map(gameContextLabel) ?? [], ...guide.collections, ...guide.trends.map(t=>t.period), ...guide.shows.map(s=>s.program+" "+s.year),
  ].join(" ").toLowerCase();
  return query.split(/\s+/).every(term => text.includes(term));
}

const quickFilters: { value: QuickFilter; label: string }[] = [{ value: "all", label: "전체" }, { value: "no-prep", label: "준비물 없음" }, { value: "high-energy", label: "텐션 올리기" }, { value: "easy", label: "진행 쉬움" }];

const peopleLabels = { small: "10명 이하", medium: "11~30명", large: "31명 이상" } as const;
const timeLabels = { quick: "10분 이하", standard: "15분 이하", long: "20분 이상" } as const;

function matchesPeople(game: GameDefinition, filter: PeopleFilter) {
  if (filter === "all") return true;
  const people = game.profile?.people;
  if (!people) return false;
  const max = people.max ?? Number.POSITIVE_INFINITY;
  if (filter === "small") return people.min <= 10;
  if (filter === "medium") return people.min <= 30 && max >= 11;
  return max >= 31;
}

function matchesTime(game: GameDefinition, filter: TimeFilter) {
  if (filter === "all") return true;
  if (filter === "quick") return game.duration <= 10;
  if (filter === "standard") return game.duration <= 15;
  return game.duration >= 20;
}

function matchesQuickFilter(game: GameDefinition, filter: QuickFilter) {
  if (filter === "all") return true;
  if (filter === "no-prep") return game.profile?.preparations.includes("없음") === true;
  if (filter === "high-energy") return game.energy >= 4;
  return game.profile?.difficulty === "easy";
}

// Start with different formats and equipment needs, keeping the user's own games first.
const starters = ["balance", "person-quiz", "charades", "time-bomb", "nunchi", "penalty-wheel"];
function starterRank(game: GameDefinition) {
  const index = starters.indexOf(game.id);
  return index === -1 ? starters.length : index;
}

function sortGames(list: GameDefinition[], sort: SortOption) {
  return [...list].sort((left, right) => {
    if (sort === "newest") return addedTime(right) - addedTime(left) || left.name.localeCompare(right.name, "ko");
    if (sort === "shortest") return left.duration - right.duration || right.energy - left.energy;
    if (sort === "largest") return (right.profile?.people.max ?? 0) - (left.profile?.people.max ?? 0) || left.duration - right.duration;
    return Number(right.source === "custom") - Number(left.source === "custom") || starterRank(left) - starterRank(right) || right.energy - left.energy || left.duration - right.duration;
  });
}

export default function GamesContent() {
  const libraryQuery = useLibraryQuery();
  const { games: catalog, loaded, failed } = useGameCatalog();
  const { games: customGames, setGames: setCustomGames } = useCustomGames();
  const { packs } = useItemPacks();
  const searchRef = useRef<HTMLInputElement>(null);
  const params = useSearchParams();
  const series = choice(gameSeries, params.get("series"));
  const origin = series === "all" ? choice(gameOrigins, params.get("origin")) : "all";
  const context = choice(eventContexts, params.get("context"));
  const people = choice(["small", "medium", "large"] as const, params.get("people"));
  const time = choice(["quick", "standard", "long"] as const, params.get("time"));
  const quickFilter = choice(quickFilters.map(option => option.value), params.get("condition"));
  const size = /^\d{1,5}$/.test(params.get("size") ?? "") ? params.get("size")! : "";
  const venue = choice(places,params.get("place"));
  const group = params.get("group") ?? "";
  const category = choice(archetypes, params.get("type"));
  const history = choice(histories.map(option => option.value), params.get("history"));
  const sort = sortOptions.find(option => option.value === params.get("sort"))?.value ?? "recommended";
  const query = params.get("q") ?? "";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GameDefinition | null>(null);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const allGames = useMemo(() => [...new Map([...catalog, ...customGames].map((game) => [game.id, game])).values()], [catalog, customGames]);
  const groups = [...new Set(catalog.flatMap(g=>editorialFor(g).collections))].sort();
  const gameList = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const matched = allGames
      .filter((game) => category === "all" || game.archetype === category)
      .filter((game) => series === "all" || gameSeriesFor(game).includes(series) || editorialFor(game).shows.some(s=>s.program===gameSeriesLabels[series]))
      .filter((game) => origin === "all" || gameOriginFor(game) === origin)
      .filter((game) => fitsEventContext(game, context))
      .filter(game => !size ? matchesPeople(game, people) : !!game.profile && game.profile.people.min <= +size && (game.profile.people.max ?? Infinity) >= +size)
      .filter(game => venue === "all" || game.places.includes(venue))
      .filter(game => !group || editorialFor(game).collections.includes(group))
      .filter((game) => matchesTime(game, time))
      .filter((game) => matchesQuickFilter(game, quickFilter))
      .filter(game => matchesPeriod(editorialFor(game), history))
      .filter(game => !normalizedQuery || matchesSearch(game, normalizedQuery));
    return sortGames(matched, sort);
  }, [allGames, category, group, size, venue, context, history, origin, people, query, quickFilter, series, sort, time]);

  // Series and origins share one collection selector; their identifiers are disjoint.
  const collection = series !== "all" ? series : origin;
  const filters = [
    [size && size+"명","size"], [venue !== "all" && placeLabels[venue],"place"], [group,"group"],
    [series !== "all" && gameSeriesLabels[series],"series"],
    [origin !== "all" && gameOriginLabels[origin],"origin"],
    [context !== "all" && gameContextLabel(context),"context"],
    [history !== "all" && histories.find(option => option.value === history)?.label,"history"],
    [!size && people !== "all" && peopleLabels[people],"people"],
    [time !== "all" && timeLabels[time],"time"],
    [quickFilter !== "all" && quickFilters.find(f => f.value === quickFilter)?.label,"condition"],
  ] as const;
  const filterLabels = filters.filter(([label])=>label);
  const hasActiveFilters = filterLabels.length > 0 || category !== "all" || query.length > 0 || sort !== "recommended";

  function clearFilters() {
    window.history.replaceState(null, "", "/games");
  }

  async function removeGame() {
    if (!deleteTarget) return;
    setCustomGames(deleteCustomGame(deleteTarget.id));
    setDeleteTarget(null);
    if (isSupabaseConfigured()) await deleteCustomGameFromCloud(deleteTarget.id);
  }

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <div><h1>게임 라이브러리</h1><p>인원과 장소부터 진행 방법까지, 모임에 맞는 게임을 비교해 보세요.</p></div>
        <Link className={buttons.primary} href="/games/new">내 게임 만들기 <span aria-hidden="true">›</span></Link>
      </header>

      <nav className={styles.categories} aria-label="게임 유형">
        {(["all", ...archetypes] as const).map((item) => (
          <button className={buttons.choice} key={item} aria-pressed={category === item} onClick={() => updateParams({ type: item })}>
            {item === "all" ? "전체" : archetypeLabels[item]}
          </button>
        ))}
      </nav>

      <section className={styles.controls} aria-label="게임 찾기">
        <div className={styles.toolbar}>
          <label className={styles.search}><Icon name="search"/><input type="search" aria-label="게임 검색" placeholder="게임, 프로그램, 장소 검색"
            ref={searchRef} value={query} onChange={event => updateParams({ q: event.target.value })} /></label>
          <button className={buttons.secondary} aria-expanded={filtersOpen} aria-controls="library-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}>
            <Icon name="filters" /> 상세 조건{filterLabels.length > 0 && ` (${filterLabels.length})`}
          </button>
        </div>
        <div id="library-filters" className={styles.filters} hidden={!filtersOpen}>
          <label className={styles.field}>정확한 인원
            <input type="text" inputMode="numeric" placeholder="예. 20명" maxLength={5} value={size} onChange={e=>updateParams({size:e.target.value.replace(/[^0-9]/g,""),people:""})} />
          </label>
          <div className={styles.field}><span>장소</span>
            <BrandSelect aria-label="장소" value={venue} onValueChange={place=>updateParams({place})} options={[{value:"all",label:"모든 장소"},...places.map(value=>({value,label:placeLabels[value]}))]}/>
          </div>
          {groups.length>0 && <div className={styles.field}><span>추천 컬렉션</span>
            <BrandSelect aria-label="추천 컬렉션" value={group} onValueChange={group=>updateParams({group})} options={[{value:"",label:"전체 모음"},...groups.map(value=>({value,label:value}))]}/>
          </div>}
          <div className={styles.field}>
            <span>프로그램·출처</span>
            <BrandSelect aria-label="컬렉션" value={collection} onValueChange={value => {
                updateParams({ series: choice(gameSeries, value), origin: choice(gameOrigins, value) });
              }}
              options={[{ value: "all", label: "전체 컬렉션" }, ...gameSeries.map(value => ({ value, label: gameSeriesLabels[value] })), ...gameOrigins.map(value => ({ value, label: gameOriginLabels[value] }))] as const} />
          </div>
          <div className={styles.field}>
            <span>모임 상황</span>
            <BrandSelect aria-label="모임 상황" value={context} onValueChange={value => updateParams({ context: value })}
              options={contextFilters} />
          </div>
          <div className={styles.field}>
            <span>인원</span>
            <BrandSelect aria-label="인원" value={people} onValueChange={value => updateParams({ people: value, size: "" })}
              options={[{ value: "all", label: "모든 인원" }, { value: "small", label: peopleLabels.small }, { value: "medium", label: peopleLabels.medium }, { value: "large", label: peopleLabels.large }] as const} />
          </div>
          <div className={styles.field}>
            <span>소요 시간</span>
            <BrandSelect aria-label="소요 시간" value={time} onValueChange={value => updateParams({ time: value })}
              options={[{ value: "all", label: "모든 시간" }, { value: "quick", label: timeLabels.quick }, { value: "standard", label: timeLabels.standard }, { value: "long", label: timeLabels.long }] as const} />
          </div>
          <div className={styles.field}>
            <span>진행 조건</span>
            <BrandSelect aria-label="진행 조건" value={quickFilter} onValueChange={value => updateParams({ condition: value })}
              options={quickFilters} />
          </div>
          <div className={styles.field}>
            <span>유행·방송 시기</span>
            <BrandSelect aria-label="유행·방송 시기" value={history} onValueChange={value => updateParams({ history: value })} options={histories} />
          </div>
        </div>
      <div className={styles.results}>
        <div className={styles.summary}><strong aria-live="polite">게임 {gameList.length}개</strong>

          {hasActiveFilters && <button className={buttons.secondary} onClick={clearFilters}>초기화</button>}
        </div>
        <BrandSelect aria-label="게임 정렬" variant="compact" value={sort} onValueChange={value => updateParams({ sort: value })}
          options={sortOptions} />
      </div>
      </section>
      {filterLabels.length > 0 && <div className={styles.chips}>{filterLabels.map(([label,key])=><button key={key} aria-label={label + " 조건 해제"} onClick={()=>updateParams({[key]:""})}>{label} ×</button>)}</div>}
      {gameList.length > 0 ? (
        <ul className={styles.grid} aria-label="게임 목록">
          {gameList.map(game => {
            const id = encodeURIComponent(game.id);
            const { tips: [tip], fit } = editorialFor(game);
            const preparations = game.profile?.preparations.join(", ");
            return <li key={game.id}>
              <article className={styles.card}>
                <Link href={`/games/${id}${libraryQuery}`} className={styles.entry} prefetch={false}>
                  <div className={styles.art}>
                    <GameCover game={game} sizes="(max-width:620px) 96vw, (max-width:1000px) 48vw, 380px" />
                    <span>{archetypeLabels[game.archetype]}</span>
                  </div>
                  <div className={styles.copy}>
                    <GameByline game={game} />
                    <h2>{game.name}</h2>
                    <p className={styles.description}>{game.description}{fit && " " + fit}</p>
                    <GameFacts game={game} extraCount={addedItemsFor(game, packs).length} />
                    <GameDates game={game} />
                  </div>
                </Link>
                <div className={styles.foot}>
                  <details className={styles.preview}>
                    <summary>진행 미리보기</summary>
                    <div>
                      <span className={styles.previewMascot} aria-hidden="true"><ParrotMascot pose="peek" /></span>
                      <b>{phaseLabels[game.phase]}{game.profile && ` · ${difficultyLabels[game.profile.difficulty]}`}</b>
                      {preparations && <p>준비물 · {preparations}</p>}
                      <p>{tip ?? game.ruleSteps[0] ?? game.hostScript}</p>
                      <Link href={`/games/${id}${libraryQuery}`}>전체 규칙 보기 ›</Link>
                    </div>
                  </details>
                  <div className={styles.cardActions}>
                    <BasketButton game={game} />
                    <GameActions game={game} />
                    {game.source === "custom" && <button className={buttons.danger} aria-label={`${game.name} 삭제`} onClick={() => setDeleteTarget(game)}>삭제</button>}
                  </div>
                </div>
              </article>
            </li>;
          })}
        </ul>
      ) : !loaded || failed ? (
        <p className={styles.empty} role="status">{failed ? "공개 게임을 불러오지 못했어요. 연결을 확인하고 새로고침해주세요." : "게임을 불러오는 중…"}</p>
      ) : (
        <div className={styles.empty}><span className={styles.emptyMascot}><ParrotMascot pose="tilt" size={88} /></span><h2>조건에 맞는 게임이 없습니다</h2><button className={buttons.secondary} onClick={clearFilters}>전체 게임 보기</button></div>
      )}

      <ConfirmDialog open={deleteTarget !== null} title="내 게임에서 삭제할까요?"
        description={`“${deleteTarget?.name ?? ""}”을 내 게임 목록에서 삭제합니다.`}
        confirmLabel="삭제하기" onCancel={() => setDeleteTarget(null)} onConfirm={removeGame} />
    </main>
  );
}
