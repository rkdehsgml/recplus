import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin/admin-access-server";
import { officialGames } from "../content/data";
import Backups from "./backups";

export default async function BackupPage({ searchParams }: PageProps<"/admin/backups">) {
  const db = await getAdminClient();
  if (!db) redirect("/");
  const games = await officialGames(db);
  const { game } = await searchParams;
  if (!games) return <p>게임 목록을 불러올 수 없습니다.</p>;
  return <Backups games={games} initial={games.find(row => row.id === game)?.id ?? ""} />;
}
