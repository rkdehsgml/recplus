import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin-access-server";
import { gameItems, officialGames } from "../content/data";
import Library from "./library";

export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  const client = await getAdminClient();
  if (!client) redirect("/");
  const { game } = await searchParams;
  const games = await officialGames(client);
  const selected = games?.find(row => row.id === game) ?? games?.[0];
  if (!games || !selected) return <p>공식 게임과 관리자 DB 설정을 확인해 주세요.</p>;
  const content = await gameItems(client, selected.id);
  if (!content) return <p>문항을 불러오지 못했어요.</p>;
  return <Library key={selected.id} game={selected.id} games={games} items={content.items} />;
}
