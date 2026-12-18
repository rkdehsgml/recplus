import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin/admin-access-server";
import { officialGames } from "./content/data";
import Dashboard from "./dashboard";

export default async function AdminPage() {
  const client = await getAdminClient();
  if (!client) redirect("/");
  const [games, pending] = await Promise.all([
    officialGames(client),
    client.from("games").select("id", { count: "exact", head: true }).eq("moderation_status", "pending_review"),
  ]);
  return <Dashboard games={games} pending={pending.count} />;
}
