import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin-access-server";
import { databaseGameSelect, gameFromDatabaseRow, type DatabaseGameRow } from "@/lib/game-database";
import { editorialFor, readEditorial } from "@/lib/editorial";
import GuideEditor from "./guide-editor";
import { officialGames } from "../content/data";

export default async function GuidesPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const client = await getAdminClient();
  if (!client) redirect("/");
  const { game } = await searchParams;
  const games = await officialGames(client);
  const selected = games?.find((g) => g.id === game) ?? games?.[0];
  if (!games || !selected) redirect("/admin");
  const [base, guide] = await Promise.all([
    client.from("games").select(databaseGameSelect).eq("id", selected.id).eq("source", "official").single(),
    client.from("game_guides").select("body,revision").eq("game_id", selected.id).maybeSingle(),
  ]);
  const item = base.data && gameFromDatabaseRow(base.data as unknown as DatabaseGameRow);
  if (!item) redirect("/admin");
  const body = guide.data ? readEditorial(guide.data.body) : editorialFor(item);
  return (
    <GuideEditor
      key={selected.id}
      game={selected}
      games={games}
      initial={body ?? editorialFor(item)}
      revision={guide.data?.revision ?? 0}
      unavailable={!!guide.error || !body}
    />
  );
}
