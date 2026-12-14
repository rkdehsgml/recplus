"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { standings } from "@/lib/audience";
import styles from "./page.module.css";

type ScreenProps = {
  game: string;
  position: string;
  time: string;
  prompt: string;
  scores: { name: string; score: number }[];
};

const labels = { standby: "대기", game: "게임", scores: "순위" } as const;

export default function Audience({ game, position, time, prompt, scores }: ScreenProps) {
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
        {(["standby", "game", "scores"] as const).map((key) =>
          <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{labels[key]}</button>
        )}
        <button type="button" onClick={() => setScreen(null)}>닫기</button>
        <span>{mode === "game" ? "다음 게임과 공개 카드도 자동으로 표시돼요. 정답과 MC 카드는 숨겨요." :
          mode === "scores" ? "현재 점수 상위 5개 이름을 공개 중이에요." : "대기 문구만 표시 중이에요."}</span>
        {createPortal(
          <main style={{ minHeight: "100vh", boxSizing: "border-box", display: "flex", flexDirection: "column",
            justifyContent: "center", gap: "3vh", padding: "6vh 7vw", color: "#f5f5f7", textAlign: "center",
            fontFamily: "Pretendard, system-ui, sans-serif", wordBreak: "keep-all", overflowWrap: "anywhere" }}>
            <strong style={{ color: "#8bc7ff", fontSize: "3vmin", letterSpacing: ".06em" }}>
              RECPLUS {mode !== "standby" && " · " + position}
            </strong>
            {mode === "standby" && <h1 style={{ fontSize: "8vmin" }}>잠시 후 시작합니다</h1>}
            {mode === "game" && <>
              <h1 style={{ margin: 0, fontSize: prompt ? "5vmin" : "9vmin" }}>{game}</h1>
              {prompt && <strong style={{ fontSize: prompt.length > 65 ? "5vmin" : "8vmin" }}>{prompt}</strong>}
              <strong style={{ fontSize: "16vmin", fontVariantNumeric: "tabular-nums",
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
