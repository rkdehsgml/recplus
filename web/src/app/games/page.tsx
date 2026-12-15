import { connection } from "next/server";
import GamesContent from "./games-content";

export default async function GamesPage() {
  await connection();
  return <GamesContent />;
}
