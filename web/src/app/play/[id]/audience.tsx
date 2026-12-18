"use client";

/**
 * [프로젝터 / 대형 TV 송출용 관객 화면 컨트롤러 (`window.open` 포털)]
 * - 진행자 노트북에서 '관객 화면 열기'를 누르면 새 팝업 창을 띄워 프로젝터로 옮길 수 있게 합니다.
 * - 모드(`대기 / 규칙 / 게임 / 순위 / 추첨`)에 따라 참가자가 봐도 되는 화면만 송출하고 정답·MC 메모는 숨깁니다.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MediaFile, type Media } from "@/components/media/item-media";
import { standings } from "@/lib/events/audience";
import styles from "./page.module.css";

type ScreenProps = {
  game: string;
  position: string;
  time: string;
  prompt: string;
  images: Media[];
  rules: string[];
  winner?: string;
  scores: { name: string; score: number }[];
};

const labels = { standby: "대기", rules: "규칙", game: "게임", scores: "순위", draw: "추첨" } as const;
type ScreenMode = keyof typeof labels;
const notes: Record<ScreenMode, string> = {
  standby: "대기 문구만 표시 중이에요.",
  rules: "현재 게임의 진행 순서를 공개 중이에요.",
  game: "다음 게임과 공개 카드도 자동으로 표시돼요. 정답과 MC 카드는 숨겨요.",
  scores: "현재 점수 상위 5개 이름을 공개 중이에요.",
  draw: "당첨자를 뽑으면 관객 화면에도 바로 표시돼요.",
};

export default function Audience({ game, position, time, prompt, images, rules, winner, scores }: ScreenProps) {
  const [screen, setScreen] = useState<Window | null>(null);
  const [mode, setMode] = useState<keyof typeof labels>("standby");
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!screen) return;
    const disconnect = () => setScreen(null);
    const close = () => screen.close();
    screen.addEventListener("pagehide", disconnect);
    window.addEventListener("pagehide", close);
    return () => {
      screen.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [screen]);

  function openScreen() {
    const child = window.open("", "_blank", "popup,width=1280,height=720");
    setBlocked(!child);
    if (!child) return;
    child.document.title = "레크플러스 · 관객 화면";
    child.document.documentElement.lang = "ko";
    child.document.body.style.margin = "0";
    child.document.body.style.background = "#111114";
    setMode("standby");
    setScreen(child);
  }

  return (
    <section className={styles.audience} aria-label="관객 화면">
      {!screen ? <>
        <button type="button" onClick={openScreen}>관객 화면 열기 ↗</button>
        <span role="status">{blocked ? "팝업을 허용하고 다시 열어주세요." : "새 창을 프로젝터로 옮긴 뒤 게임을 공개하세요."}</span>
      </> : <>
        <span>관객 화면</span>
        {(Object.keys(labels) as ScreenMode[]).map((key) =>
          <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{labels[key]}</button>
        )}
        <button type="button" onClick={() => setScreen(null)}>닫기</button>
        <span>{notes[mode]}</span>
        {createPortal(
          <main style={{ minHeight: "100vh", boxSizing: "border-box", display: "flex", flexDirection: "column",
            justifyContent: "center", gap: "3vh", padding: "6vh 7vw", color: "#f5f5f7", textAlign: "center",
            fontFamily: "Pretendard, system-ui, sans-serif", wordBreak: "keep-all", overflowWrap: "anywhere" }}>
            <strong style={{ color: "#8bc7ff", fontSize: "3vmin", letterSpacing: ".06em" }}>
              RECPLUS {mode !== "standby" && " · " + position}
            </strong>
            {mode === "standby" && <h1 style={{ fontSize: "8vmin" }}>잠시 후 시작합니다</h1>}
            {mode === "rules" && <>
              <h1 style={{ margin: 0, fontSize: "6vmin" }}>{game}</h1>
              {rules.length ? <ol style={{ alignSelf: "center", margin: 0, paddingInlineStart: "1.5em", textAlign: "left", fontSize: "4vmin", lineHeight: 1.55 }}>
                {rules.map((rule, index) => <li key={index}>{rule}</li>)}
              </ol> : <p style={{ fontSize: "4vmin" }}>진행자의 설명을 들어주세요.</p>}
            </>}
            {mode === "draw" && <>
              <h1 style={{ margin: 0, fontSize: "5vmin" }}>경품 추첨</h1>
              <strong style={{ fontSize: winner ? "10vmin" : "6vmin", color: "#ffd378" }}>{winner || "잠시 후 당첨자를 발표합니다"}</strong>
            </>}
            {mode === "game" && <>
              <h1 style={{ margin: 0, fontSize: prompt ? "5vmin" : "9vmin" }}>{game}</h1>
              {prompt && <strong style={{ fontSize: prompt.length > 65 ? "5vmin" : "8vmin" }}>{prompt}</strong>}
              {images.map(image => <MediaFile key={image.object_path} media={image} projection />)}
              <strong style={{ fontSize: images.length ? "8vmin" : "16vmin", fontVariantNumeric: "tabular-nums",
                color: time === "00:00" ? "#ff6961" : "#8bc7ff" }}>{time}</strong>
            </>}
            {mode === "scores" && <>
              <h1 style={{ margin: 0, fontSize: "5vmin" }}>현재 순위</h1>
              {standings(scores).slice(0, 5).map(({ name, rank, score }, index) =>
                <div key={index} style={{ display: "flex", gap: "3vw", alignItems: "center", padding: "2vh 3vw",
                  background: rank === 1 ? "#143c64" : "#25252b", borderRadius: "2vmin", fontSize: "4vmin" }}>
                  <b style={{ color: "#8bc7ff" }}>{rank}위</b>
                  <strong style={{ flex: 1, textAlign: "left" }}>{name}</strong>
                  <b>{score}점</b>
                </div>
              )}
            </>}
          </main>, screen.document.body)}
      </>}
    </section>
  );
}
