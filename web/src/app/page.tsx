"use client";

import Link from "next/link";
import { useGameCatalog } from "@/lib/use-game-catalog";
import { gamePeopleLabel, gameTeamLabel } from "@/lib/game-discovery";
import { gamePaletteFor } from "@/lib/game-palette";
import { archetypeLabels, gameSeriesLabels, phaseLabels } from "@/lib/game-types";
import { FeaturedGameDeck } from "./featured-game-deck";
import { MotionReveal } from "./motion-reveal";
import BrandLogo from "./ui/brand-logo";
import ParrotMascot from "./ui/parrot-mascot";
import styles from "./page.module.css";

const situations = [
  { id: "mt", icon: "🏕️", title: "MT·친구 모임", description: "처음 어색함을 풀고 텐션을 올려요." },
  { id: "orientation", icon: "🎒", title: "새터·OT", description: "많은 인원이 함께 참여할 게임이에요." },
  { id: "bus", icon: "🚌", title: "버스 이동", description: "준비물 없이 앉아서 바로 시작해요." },
  { id: "workshop", icon: "🧩", title: "워크숍", description: "협업과 분위기 전환에 좋아요." },
  { id: "dinner", icon: "🍽️", title: "회식", description: "테이블에서도 부담 없이 즐겨요." },
] as const;

const collections = [
  { id: "new-journey", note: "순발력과 재치로 도전하는 미션" },
  { id: "earth-arcade", note: "승부욕을 깨우는 스피드 게임" },
] as const;

export default function Home() {
  const { games, loaded, failed } = useGameCatalog();
  const preferred = ["balance", "choseong", "speed-quiz", "charades"];
  const deckGames = [...preferred.flatMap(id => games.filter(game => game.id === id)),
    ...games.filter(game => !preferred.includes(game.id))].slice(0,4);
  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <div className={styles.heroHeadline}>
            <span className={styles.heroMascot} aria-hidden="true"><ParrotMascot pose="think" /></span>
            <h1>오늘 모임엔<br /><em>어떤 게임이 좋을까?</em></h1>
          </div>
          <p>친구들과의 MT부터 회사 워크숍까지.<br />인원과 장소에 딱 맞는 게임을 찾아보세요.</p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryButton} href="/games">게임 찾아보기</Link>
            <Link href="/create">행사 준비하기 <span aria-hidden="true">›</span></Link>
          </div>
        </div>
        <FeaturedGameDeck games={deckGames} />
      </section>

      <MotionReveal className={styles.section}>
        <div className={styles.sectionHead}><h2>예능 속 게임 모아보기</h2><Link href="/games">전체 게임 보기 <span>›</span></Link></div>
        <div className={styles.archiveGrid}>{collections.map(({ id, note }) =>
          <Link className={styles.archiveCard} href={`/games?series=${id}`} key={id}>
            <div className={styles.art} aria-hidden="true"><i /><i /><i /></div>
            <small>{note}</small><h3>{gameSeriesLabels[id]}</h3>
            <b>{loaded && !failed ? games.filter(game => game.series?.includes(id)).length + "개 게임" : "게임 보기"} <span>›</span></b>
          </Link>)}</div>
      </MotionReveal>

      <MotionReveal className={styles.section}>
        <div className={styles.sectionHead}><h2>어떤 자리인가요?</h2></div>
        <div className={styles.situationGrid}>
          {situations.map(situation => <Link className={styles.situation} href={`/games?context=${situation.id}`} key={situation.id}>
            <span aria-hidden="true">{situation.icon}</span><h3>{situation.title}</h3><p>{situation.description}</p></Link>)}
        </div>
      </MotionReveal>

      {deckGames.length > 0 && <MotionReveal className={styles.section}>
        <div className={styles.sectionHead}><h2>가볍게 시작하는 첫 게임</h2></div>
        <div className={styles.featuredGrid}>
          {deckGames.filter(game => game.id !== "speed-quiz").map(game => (
            <Link className={styles.gameCard} data-palette={gamePaletteFor(game.archetype)} href={`/games/${game.id}`} key={game.id}>
              <small>{archetypeLabels[game.archetype]} · {phaseLabels[game.phase]} 추천</small>
              <h3>{game.name}</h3><p>{game.description}</p>
              <strong>{game.duration}분 · {gamePeopleLabel(game)} · {gameTeamLabel(game)}</strong>
            </Link>
          ))}
        </div>
      </MotionReveal>}

      <MotionReveal className={styles.planPrompt}>
        <div className={styles.promptCopy}>
          <span className={styles.promptTag}>큐와 함께 5분 완성</span>
          <h2>게임을 골랐다면,<br />행사 순서도 정해볼까요?</h2>
          <p>장소와 인원만 알려주면 오프닝부터 피날레까지 어색할 틈 없이 짜드려요.</p>
          <Link className={styles.primaryButton} href="/create">행사 준비하기</Link>
        </div>
        <div className={styles.giantCueStage} aria-hidden="true">
          <ParrotMascot pose="giant-stage" />
        </div>
      </MotionReveal>
      <footer className={styles.footer}><BrandLogo size="sm" /><Link href="/terms">이용약관</Link><Link href="/privacy">개인정보처리방침</Link></footer>
    </main>
  );
}
