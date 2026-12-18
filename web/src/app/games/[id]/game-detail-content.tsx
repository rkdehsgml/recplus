"use client";

/**
 * [개별 게임 상세 안내 · 진행 대본 · 룰 설명 화면 (`/games/[id]`)]
 * - 게임 개요, 준비물, 진행 순서, MC 대본, 에디토리얼 팁을 보여주고 커스텀 게임 공개 검수 제출도 지원합니다.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { BasketButton } from "@/components/layout/event-basket";
import ParrotMascot from "@/components/mascots/parrot-mascot";
import { saveCustomGameToCloud, submitCustomGame } from "@/lib/games/custom-game-store";
import { updateCustomGame } from "@/lib/games/custom-games";
import { editorialFor } from "@/lib/games/editorial";
import { gameItemsFor } from "@/lib/games/game-catalog";
import { gameContextLabel, gamePeopleLabel, gameTeamLabel } from "@/lib/games/game-discovery";
import { archetypeLabels, difficultyLabels, phaseLabels, placeLabels } from "@/lib/games/game-types";
import { addedItemsFor } from "@/lib/games/item-packs";
import { useCustomGames } from "@/lib/games/use-custom-games";
import { useGameCatalog } from "@/lib/games/use-game-catalog";
import { useItemPacks } from "@/lib/games/use-item-packs";
import { GameActions, GameByline, GameCover, useLibraryQuery, GameDates } from "../game-ui";
import styles from "./page.module.css";

export default function GameDetailContent({ id }: { id: string }) {
  const libraryQuery = useLibraryQuery();
  const { games: catalog, loaded, failed } = useGameCatalog();
  const { games: customGames, setGames: setCustomGames } = useCustomGames();
  const { packs } = useItemPacks();
  const [submissionNote, setSubmissionNote] = useState("");
  const [sharingConsent, setSharingConsent] = useState(false);
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const game = useMemo(() => customGames.find((item) => item.id === id) ?? catalog.find((item) => item.id === id), [catalog, customGames, id]);
  const relatedGames = useMemo(() => {
    if (!game?.profile) return [];
    return catalog.filter((item) => item.id !== game.id && item.profile?.contexts.some((context) => game.profile?.contexts.includes(context))).slice(0, 3);
  }, [catalog, game]);

  if (!game && (!loaded || failed)) return <main className={styles.empty} role="status">{failed ? "게임을 불러오지 못했어요. 연결을 확인해주세요." : "게임을 불러오는 중…"}</main>;
  if (!game) {
    return <main className={styles.empty}><span className={styles.emptyMascot}><ParrotMascot pose="tilt" size={92} /></span><h1>게임을 찾지 못했어요.</h1><p>게임 라이브러리에서 다시 찾아주세요.</p><Link href={`/games${libraryQuery}`}>게임 라이브러리 보기</Link></main>;
  }

  const addedItems = addedItemsFor(game, packs);
  const items = [...gameItemsFor(game), ...addedItems];
  const { tips, fit, trends, shows } = editorialFor(game);
  const planPath = `/create?game=${encodeURIComponent(game.id)}`;
  const profile = game.profile;


  async function requestReview() {
    if (!game || game.source !== "custom") return;
    if (!sharingConsent) {
      setSubmissionMessage("공개 검수를 요청하려면 공개 동의가 필요해요.");
      return;
    }
    setSubmitting(true);
    setSubmissionMessage("");
    const saved = await saveCustomGameToCloud(game);
    if (saved === "signed-out") {
      setSubmitting(false);
      setSubmissionMessage("로그인한 뒤 공개 검수를 요청할 수 있어요.");
      return;
    }
    if (saved === "failed" || await submitCustomGame(game.id, submissionNote) === "failed") {
      setSubmitting(false);
      setSubmissionMessage("검수 요청을 보내지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    setCustomGames(updateCustomGame(game.id, { moderationStatus: "pending_review" }));
    setSubmitting(false);
    setSubmissionMessage("공개 검수를 요청했어요. 운영자 검토 후 라이브러리에 반영됩니다.");
  }

  return (
    <main className={styles.page}>
      <Link className={styles.breadcrumb} href={`/games${libraryQuery}`}>‹ 게임 라이브러리</Link>
      <section className={styles.hero}>
        <div className={styles.heroArt}><GameCover game={game} sizes="(max-width:760px) 95vw, 480px" /></div>
        <div className={styles.heroCopy}>
          <GameByline game={game} />
          <h1>{game.name}</h1>
          <p>{game.description}{fit && " " + fit}</p>
          <GameDates game={game} />
          <div className={styles.heroActions}>
            <Link className={styles.primary} href={planPath}>이 게임으로 행사 준비</Link>
            {items.length > 0 && <Link href={`/games/${game.id}/items${libraryQuery}`}>문항 {items.length}개 보기 · 선택 ›</Link>}
            <BasketButton game={game} />
            <GameActions game={game} />
          </div>
        </div>
      </section>

      {game.source === "custom" && <section className={styles.submission}>
        <div><p>COMMUNITY</p><h2>커뮤니티 공개 상태</h2><span>{game.moderationStatus === "pending_review" ? "운영자가 게임 내용과 공개 동의를 검토하고 있어요." : game.moderationStatus === "published" ? "검수를 통과해 공개 라이브러리에 노출 중이에요." : game.moderationStatus === "rejected" ? "검토 메모를 반영한 뒤 다시 요청할 수 있어요." : "내 게임은 기본적으로 나에게만 보입니다."}</span></div>
        {game.reviewNote && <p className={styles.reviewNote}>검토 메모 · {game.reviewNote}</p>}
        {(game.moderationStatus === undefined || game.moderationStatus === "draft" || game.moderationStatus === "rejected") && <div className={styles.submissionForm}>
          <Link href={`/games/${game.id}/edit`}>게임 내용과 문항 수정 →</Link>
          <label>운영자에게 남길 말 <small>선택</small><textarea value={submissionNote} onChange={(event) => setSubmissionNote(event.target.value)} maxLength={1000} /></label>
          <label className={styles.submissionConsent}><input type="checkbox" checked={sharingConsent} onChange={(event) => setSharingConsent(event.target.checked)} /><span>게임 내용과 문항이 검수 후 공개되는 것에 동의합니다.</span></label>
          <button type="button" onClick={() => void requestReview()} disabled={submitting}>{submitting ? "요청 중…" : "공개 검수 요청"}</button>
        </div>}
        {submissionMessage && <p className={styles.submissionMessage} role="status">{submissionMessage}</p>}
      </section>}

      <section className={styles.overview} aria-label="게임 운영 정보">
        <article><span>권장 인원</span><strong>{gamePeopleLabel(game)}</strong></article>
        <article><span>팀 운영</span><strong>{gameTeamLabel(game)}</strong></article>
        <article><span>권장 시간</span><strong>{game.duration}분</strong></article>
        <article><span>진행 난이도</span><strong>{profile ? difficultyLabels[profile.difficulty] : "정보 준비 중"}</strong></article>
      </section>

      <div className={styles.contentGrid}>
        <div className={styles.mainContent}>
          <section className={styles.panel}>
            <h2>진행 방법</h2>
            <ol>{game.ruleSteps.map((step, index) => <li key={index}><span>{index + 1}</span>{step}</li>)}</ol>
            {game.hostScript && <blockquote className={styles.hostQuote}><span className={styles.quoteMascot} aria-hidden="true"><ParrotMascot pose="peek-mc" /></span><b>진행자 첫 멘트</b>“{game.hostScript}”</blockquote>}
          </section>
          <section className={styles.panel}>
            <h2>문제와 제시어 <small>{items.length}개</small></h2>
            {addedItems.length > 0 && <p>내가 추가한 문항 {addedItems.length}개 포함</p>}
            {items.length ? <>
              {items.slice(0, 3).map(item => <div className={styles.sample} key={item.id}>
                <span>{item.prompt}</span>
                {item.kind === "quiz" && item.answer && <details><summary>정답</summary>{item.answer}</details>}
                {item.kind === "host-only" && <small>진행자용</small>}
              </div>)}
              <Link className={styles.packLink} href={`/games/${game.id}/items${libraryQuery}`}>문항 보기 · 선택 ›</Link>
            </> : <p>아직 등록된 문항이 없어요.</p>}
          </section>
          {(trends.length > 0 || shows.length > 0) && <section className={styles.panel}>
            <h2>{trends.length && shows.length ? "유행과 방송 기록" : shows.length ? "방송 기록" : "유행 시기"}</h2>
            {trends.map((t,i)=><div className={styles.record} key={i}><strong>{t.period}</strong>{t.note && <p>{t.note}</p>}</div>)}
            {shows.map((show,i)=><div key={i} className={styles.record}>
              <strong>{show.year && show.year+"년 방송 · "}{show.program}{show.season && " 시즌 "+show.season}{show.episode && " "+show.episode+"회"}</strong>
              {show.note && <p>{show.note}</p>}
            </div>)}
          </section>}
        </div>
        <aside className={styles.sideContent}>
          <section className={styles.panel}>
            <h2>시작 전 체크</h2>
            <dl>
              <div><dt>진행 순서</dt><dd>{phaseLabels[game.phase]} · {archetypeLabels[game.archetype]}</dd></div>
              <div><dt>준비물</dt><dd>{profile?.preparations.join(", ") || "정보 없음"}</dd></div>
              <div><dt>추천 장소</dt><dd>{(profile?.places ?? game.places).map(place => placeLabels[place]).join(", ")}</dd></div>
              {!!profile?.contexts.length && <div><dt>추천 모임</dt><dd>{profile.contexts.map(gameContextLabel).join(", ")}</dd></div>}
            </dl>
          </section>
          {tips.length > 0 && <section className={styles.tip}><span className={styles.tipMascot} aria-hidden="true"><ParrotMascot pose="peek" /></span><h2>진행 팁</h2>{tips.map((tip,i)=><p key={i}>{tip}</p>)}</section>}
        </aside>
      </div>

      {relatedGames.length > 0 && <section className={styles.related}>
        <h2>함께 하기 좋은 게임</h2>
        <div>{relatedGames.map(item => <Link href={`/games/${item.id}${libraryQuery}`} key={item.id}>
          <div><GameCover game={item} sizes="100px" /></div>
          <span><strong>{item.name}</strong><small>{gamePeopleLabel(item)} · {item.duration}분</small></span><b>›</b>
        </Link>)}</div>
      </section>}
    </main>
  );
}
