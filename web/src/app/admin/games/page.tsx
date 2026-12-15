import AdminContent from "../admin-content";

export default async function GamesPage({ searchParams }: PageProps<"/admin/games">) {
  const { filter, game } = await searchParams;
  return <AdminContent initialFilter={typeof filter === "string" ? filter : ""}
    initialGame={typeof game === "string" ? game : ""} />;
}
