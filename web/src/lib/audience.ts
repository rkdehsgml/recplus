import type { GameItem } from "./game-types";

export function publicPrompt(item?: GameItem) {
  return item?.kind === "quiz" || item?.kind === "prompt" ? item.prompt : "";
}

export function standings(rows: { name: string; score: number }[]) {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map(({ name, score }, i) => {
    if (!i || sorted[i - 1].score !== score) rank = i + 1;
    return { name, score, rank };
  });
}
