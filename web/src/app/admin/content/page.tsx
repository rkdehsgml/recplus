import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/admin-access-server";
import { gameItems, officialGames } from "./data";
import ContentManager from "./content-manager";
import styles from "./page.module.css";

export default async function ContentPage({ searchParams }: PageProps<"/admin/content">) {
  const client = await getAdminClient();
  if (!client) redirect("/");
  const {data:{user}} = await client.auth.getUser();
  if (!user) redirect("/");
  const { game } = await searchParams;
  const games = await officialGames(client);
  const selected = game ? games?.find(entry => entry.id === game) : games?.[0];
  const content = selected && await gameItems(client, selected.id);
  if (!games || !selected || !content || selected.count !== content.items.length) {
    return <main className={styles.page}>
      <Link href="/admin">‹ 관리자</Link>
      <h1>{games?.length === 0 ? "공식 게임을 먼저 등록하세요." : "공식 게임 문항을 불러올 수 없어요."}</h1>
      <Link href={games?.length === 0 ? "/admin/games/new" : "/admin/content"}>
        {games?.length === 0 ? "게임 등록하기" : "목록 다시 열기"}
      </Link>
    </main>;
  }
  return <ContentManager owner={user.id} key={user.id + ":" + selected.id} games={games} game={selected} {...content} />;
}
