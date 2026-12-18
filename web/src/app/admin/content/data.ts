import type { getAdminClient } from "@/lib/admin/admin-access-server";
import type { Item } from "@/lib/games/content-items";

type Client = NonNullable<Awaited<ReturnType<typeof getAdminClient>>>;

export type ManagedGame = {
  id: string;
  name: string;
  revision: number;
  moderation_status: string;
  archetype: string;
  count: number;
  updated_at: string;
  flagged: boolean | null;
};

export async function officialGames(client: Client) {
  const {data:flags,error} = await client.rpc("admin_question_flags");
  const marked = !error && Array.isArray(flags) ? new Set<string>(flags) : null;
  const games: ManagedGame[] = [];
  while (true) {
    const result = await client.from("games")
      .select("id, name, revision, updated_at, moderation_status, archetype, game_items(count)")
      .eq("source", "official").is("trashed_at", null).order("id").range(games.length, games.length + 499);
    if (result.error) return null;
    for (const { game_items, ...game } of result.data) {
      games.push({ ...game, flagged: marked?.has(game.id) ?? null, count: game_items[0].count });
    }
    if (result.data.length < 500) break;
  }
  return games.sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export async function gameItems(client: Client, gameId: string) {
  const items: Item[] = [];
  let hasMetadata = false;
  while (true) {
    const { data, error } = await client.from("game_items")
      .select("*")
      .eq("game_id", gameId).order("position").order("id").range(items.length, items.length + 499);
    if (error) return null;
    // Read both schema versions without requesting absent columns on each page.
    if (!items.length) {
      if (data.length) {
        hasMetadata = "category" in data[0] && "difficulty" in data[0];
      } else {
        const probe = await client.from("game_items").select("category, difficulty").eq("game_id", gameId).limit(0);
        if (probe.error && probe.error.code !== "42703") return null;
        hasMetadata = !probe.error;
      }
    }
    for (const { id, kind, prompt, answer, hint, position, category, difficulty } of data) {
      items.push({ id, kind, prompt, position, answer: answer ?? "", hint: hint ?? "", category: category ?? "", difficulty: difficulty ?? "" });
    }
    if (data.length < 500) return { items, hasMetadata };
  }
}
