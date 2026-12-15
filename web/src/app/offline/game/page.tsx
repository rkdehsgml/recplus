import GameEditor from "@/app/admin/games/game-editor";

// Anonymous shell only. The editor checks the account before loading any draft.
export default function OfflineGamePage() {
  return <GameEditor mode="create" />;
}
