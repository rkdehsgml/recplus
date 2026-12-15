"use server";

import { getAdminClient } from "@/lib/admin-access-server";
import { itemKey, maxBatch, validateDraft, type Draft } from "@/lib/content-items";
import { gameItems } from "./data";

export type Change =
  | { type: "classify"; ids: string[]; category: string; difficulty: string }
  | { type: "insert"; rows: Draft[] }
  | { type: "edit"; id: string; row: Draft }
  | { type: "delete"; id: string }
  | { type: "move"; id: string; direction: -1 | 1 };

const conflict = "게임 내용이 변경됐어요. 새로고침 후 다시 확인해 주세요.";
const failed = "저장하지 못했어요. 연결과 관리자 권한을 확인해 주세요.";

export async function changeContent(owner: string, gameId: string, revision: number, change: Change) {
  const client = await getAdminClient();
  if (!client || (await client.auth.getUser()).data.user?.id !== owner) return "작성한 관리자 계정으로 로그인해주세요.";
  if (!gameId || typeof gameId !== "string" || !change || typeof change !== "object") return failed;

  const { data: game } = await client.from("games").select("revision")
    .eq("id", gameId).eq("source", "official").is("trashed_at", null).single();
  if (!game || game.revision !== revision) return conflict;

  const content = await gameItems(client, gameId);
  if (!content) return failed;
  const { items, hasMetadata } = content;
  if (change.type === "classify") {
    const { ids, category, difficulty } = change;
    if (!hasMetadata || !Array.isArray(ids) || !ids.length || ids.length > 20 ||
      typeof category !== "string" || category.length > 60 || (!category.trim() && !difficulty) ||
      !["", "easy", "moderate", "advanced"].includes(difficulty)) return failed;
    const known = new Set(items.map(item => item.id));
    if (!ids.every(id => known.has(id))) return conflict;
    const { error, data } = await client.from("game_items").update({
      ...(category.trim() && { category: category.trim() }),
      ...(difficulty && { difficulty }),
    }).eq("game_id", gameId).in("id", ids).select("id");
    return error ? failed : data.length === ids.length ? null : conflict;
  }
  const index = "id" in change ? items.findIndex(item => item.id === change.id) : -1;
  if (change.type !== "insert" && index < 0) return conflict;

  if (change.type === "delete") {
    const result = await client.from("game_items").delete().eq("game_id", gameId).eq("id", change.id).select("id").single();
    return result.error ? failed : null;
  }

  function fields({ kind, prompt, answer, hint, category, difficulty }: Draft) {
    return { kind, prompt, answer: answer || null, hint: hint || null,
      ...(hasMetadata ? { category: category || null, difficulty: difficulty || null } : {}) };
  }

  if (change.type === "move") {
    const other = items[index + change.direction];
    if (![1, -1].includes(change.direction) || !other) return conflict;
    const current = items[index];
    const result = await client.from("game_items").upsert([
      { ...fields(current), game_id: gameId, id: current.id, position: other.position },
      { ...fields(other), game_id: gameId, id: other.id, position: current.position },
    ]);
    return result.error ? failed : null;
  }

  if (change.type !== "insert" && change.type !== "edit") return failed;
  const input = change.type === "insert" ? change.rows : [change.row];
  if (!Array.isArray(input) || !input.length || input.length > maxBatch) return failed;
  const keys = new Set(items.filter(item => change.type !== "edit" || item.id !== change.id).map(itemKey));
  const drafts: Draft[] = [];
  try {
    for (const row of input) {
      const draft = validateDraft(row, gameId, hasMetadata);
      const key = itemKey(draft);
      if (keys.has(key)) return "중복 문항이 있습니다. 내용을 확인해 주세요.";
      keys.add(key);
      drafts.push(draft);
    }
  } catch (error) {
    return (error as Error).message;
  }

  if (change.type === "edit") {
    const result = await client.from("game_items").update(fields(drafts[0]))
      .eq("game_id", gameId).eq("id", change.id).select("id").single();
    return result.error ? failed : null;
  }
  const start = (items.at(-1)?.position ?? -1) + 1;
  const result = await client.from("game_items").insert(drafts.map((row, i) => ({
    ...fields(row), game_id: gameId, id: crypto.randomUUID(), position: start + i,
  })));
  return result.error ? failed : null;
}
