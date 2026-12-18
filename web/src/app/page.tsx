"use client";

/**
 * [레크플러스 메인 홈 화면 (`/
`)]
 *
 * 화면 구성 5단계:
 * 1. 히어로 영역 (`styles.hero`): 메인 카피, 게임 찾기 / 행사 준비하기 버튼, 대표 게임 카드 덱
 * 2. 예능 아카이브 (`collections`): 신서유기 · 지구오락실 컬렉션 바로가기
 * 3. 자리(상황)별 추천 (`situations`): MT, 새터, 버스, 워크숍, 회식 필터 진입
 * 4. 첫 게임 추천 카드 (`deckGames`): 가볍게 시작하기 좋은 대표 게임 3종
 * 5. 하단 큐시트 유도 배너 (`styles.planPrompt`): 행사 순서 자동 생성 안내
 */
import Link from "next/link";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import { gamePeopleLabel, gameTeamLabel } from "@/lib/games/game-discovery";
import { gamePaletteFor } from "@/lib/games/game-palette";
import { archetypeLabels, gameSeriesLabels, phaseLabels } from "@/lib/games/game-types";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { FeaturedGameDeck } from "./_components/featured-game-deck";
import { MotionReveal } from "./_components/motion-reveal";
import styles from "./page.module.css";

/** 홈 화면 '어떤 자리인가요?' 섹션에 노출할 상황별 바로가기 목록 */
const situations = [
  { id: "mt", icon: "🏕️", title: "MT·친구 모임", description: "처음 어색함을 풀고 텐션을 올려요." },
  { id: "orientation", icon: "🎒", title: "새터·OT", description: "많은 인원이 함께 참여할 게임이에요." },
  { id: "bus", icon: "🚌", title: "버스 이동", description: "준비물 없이 앉아서 바로 시작해요." },
  { id: "workshop", icon: "🧩", title: "워크숍", description: "협업과 분위기 전환에 좋아요." },
  { id: "dinner", icon: "🍽️", title: "회식", description: "테이블에서도 부담 없이 즐겨요." },
] as const;

/** 예능 프로그램별 게임 모아보기 카드 설정 */
const collections = [
  { id: "new-journey", note: "순발력과 재치로 도전하는 미션" },
  { id: "earth-arcade", note: "승부욕을 깨우는 스피드 게임" },
] as const;

/** 히어로 카드 덱에 우선 노출할 대표 게임 ID 순서 */
const PREFERRED_HOME_GAME_IDS = ["balance", "choseong", "speed-quiz", "charades"];

export default function Home() {
  const { games, loaded, failed } = useGameCatalog();

  // 우선 노출 게임 4종을 먼저 찾고, 부족하면 나머지 게임으로 채워 최대 4장을 구성합니다.
  const deckGames = [
    ...PREFERRED_HOME_GAME_IDS.flatMap((id) => games.filter((game) => game.id === id)),
    ...games.filter((game) => !PREFERRED_HOME_GAME_IDS.includes(game.id)),
  ].slice(0, 4);

  return (
    <main className={styles.page}>
      {/* 1. 히어로 영역 */}
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <div className={styles.heroHeadline}>
            <span className={styles.heroMascot} aria-hidden="true">
              <ParrotMascot pose="think" />
            </span>
            <h1>
              오늘 모임엔
              <br />
              <em>어떤 게임이 좋을까?</em>
            </h1>
          </div>
          <p>
            친구들과의 MT부터 회사 워크숍까지.
            <br />
            인원과 장소에 딱 맞는 게임을 찾아보세요.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryButton} href="/games">게임 찾아보기</Link>
            <Link href="/create">
              행사 준비하기 <span aria-hidden="true">›</span>
            </Link>
          </div>
        </div>
        <FeaturedGameDeck games={deckGames} />
      </section>

      {/* 2. 예능 프로그램별 게임 컬렉션 */}
      <MotionReveal className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>예능 속 게임 모아보기</h2>
          <Link href="/games">전체 게임 보기 <span>›</span></Link>
        </div>
        <div className={styles.archiveGrid}>
          {collections.map(({ id, note }) => {
            const count = games.filter((game) => game.series?.includes(id)).length;
            return (
              <Link className={styles.archiveCard} href={`/games?series=${id}`} key={id}>
                <div className={styles.art} aria-hidden="true"><i /><i /><i /></div>
                <small>{note}</small>
                <h3>{gameSeriesLabels[id]}</h3>
                <b>
                  {loaded && !failed ? `${count}개 게임` : "게임 보기"} <span>›</span>
                </b>
              </Link>
            );
          })}
        </div>
      </MotionReveal>

      {/* 3. 모임 상황별 탐색 */}
      <MotionReveal className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>어떤 자리인가요?</h2>
        </div>
        <div className={styles.situationGrid}>
          {situations.map((situation) => (
            <Link className={styles.situation} href={`/games?context=${situation.id}`} key={situation.id}>
              <span aria-hidden="true">{situation.icon}</span>
              <h3>{situation.title}</h3>
              <p>{situation.description}</p>
            </Link>
          ))}
        </div>
      </MotionReveal>

      {/* 4. 가볍게 시작하는 첫 게임 카드 */}
      {deckGames.length > 0 && (
        <MotionReveal className={styles.section}>
          <div className={styles.sectionHead}>
            <h2>가볍게 시작하는 첫 게임</h2>
          </div>
          <div className={styles.featuredGrid}>
            {deckGames
              .filter((game) => game.id !== "speed-quiz")
              .map((game) => (
                <Link
                  className={styles.gameCard}
                  data-palette={gamePaletteFor(game.archetype)}
                  href={`/games/${game.id}`}
                  key={game.id}
                >
                  <small>{archetypeLabels[game.archetype]} · {phaseLabels[game.phase]} 추천</small>
                  <h3>{game.name}</h3>
                  <p>{game.description}</p>
                  <strong>{game.duration}분 · {gamePeopleLabel(game)} · {gameTeamLabel(game)}</strong>
                </Link>
              ))}
          </div>
        </MotionReveal>
      )}

      {/* 5. 하단 큐시트 자동 생성 안내 */}
      <MotionReveal className={styles.planPrompt}>
        <div className={styles.promptCopy}>
          <span className={styles.promptTag}>큐와 함께 가볍게 준비</span>
          <h2>
            게임을 골랐다면,
            <br />
            행사 순서도 정해볼까요?
          </h2>
          <p>장소와 인원만 알려주면 오프닝부터 피날레까지 어색할 틈 없이 짜드려요.</p>
          <Link className={styles.primaryButton} href="/create">행사 준비하기</Link>
        </div>
        <div className={styles.giantCueStage} aria-hidden="true">
          <ParrotMascot pose="giant-stage" />
        </div>
      </MotionReveal>
    </main>
  );
}
