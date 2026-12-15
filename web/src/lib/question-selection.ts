import type { GameItem } from "./game-types";

export function drawQuestions(ids: string[], count: number) {
  const pool = [...new Set(ids)];
  if (!Number.isInteger(count) || count < 1 || count > pool.length) return [];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function selectedQuestions(items: GameItem[], ids?: string[]) {
  if (!ids) return items;
  const allowed = new Set(ids);
  return items.filter(item => allowed.delete(item.id));
}

export function readSelection(token: string, game: string) {
  try {
    const data = JSON.parse(sessionStorage.getItem("recplus.pick." + token) ?? "null");
    if (data?.game === game && Array.isArray(data.ids) && data.ids.length &&
        data.ids.every((id: unknown) => typeof id === "string")) return data.ids as string[];
  } catch { /* Show a recovery message if storage is blocked. */ }
}
