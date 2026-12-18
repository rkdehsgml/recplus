/**
 * [클라우드 행사 큐시트 저장소]
 * - 로그인 사용자의 큐시트(행사 플랜)를 Supabase DB에 저장·조회·보관·삭제하고,
 *   비회원 시절 기기에 만들어둔 로컬 큐시트와 일지를 로그인 계정으로 안전하게 이전합니다.
 */
import type { EventTeam, RecommendedGame, RecommendationInput } from "@/engine/recommend";
import { places, type Place } from "../games/game-types";
import { createSupabaseBrowserClient } from "../supabase/client";
import { deleteCueSheet, cacheCueSheet, getCueSheet, guestPlans, type SavedCueSheet, type SavedCueSheetGame } from "./cuesheets";
import { clearPlaySession } from "./play-session";
import { adoptLocalJournal, clearDeviceJournal } from "./event-journal";
import { eventGroups, type EventGroup, type EventPlanConditionCompletionState } from "./event-plan-contract";
import { gameFromDatabaseRow, type DatabaseGameRow } from "../games/game-database";

type CloudSaveResult =
  | { status: "synced"; revision: number; ownerId: string; legacy: boolean }
  | { status: "signed-out" }
  | { status: "failed" };


type CloudPlanGameRow = {
  selected_item_ids?: string[] | null;
  play_mode?: "team" | "personal";
  allocated_minutes: number | null;
  game_id: string;
  game_snapshot: unknown;
  plan_item_id: string;
  position: number;
};

type CloudPlanRow = {
  owner_id: string;
  scheduled_for?: string | null;
  archived_at: string | null;
  condition_completion_state: string;
  created_at: string;
  event_constraints: unknown;
  event_group: string | null;
  event_plan_games?: CloudPlanGameRow[] | null;
  event_type: string | null;
  id: string;
  mode: string;
  name: string;
  people: number;
  place: string;
  revision: number;
  target_minutes: number;
  teams: unknown;
  updated_at: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isTeam(value: unknown): value is EventTeam {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isRecommendedGame(value: unknown): value is RecommendedGame {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.allocatedDuration === "number" &&
    typeof value.reason === "string" &&
    (value.playMode === undefined || value.playMode === "team" || value.playMode === "personal")
  );
}

function isConditionCompletionState(value: unknown): value is EventPlanConditionCompletionState {
  return value === "needs_enrichment" || value === "complete";
}

function gameFromSnapshot(
  row: CloudPlanGameRow,
  eventMode: RecommendationInput["mode"],
): SavedCueSheetGame | null {
  if (isRecommendedGame(row.game_snapshot)) {
    return {
      ...row.game_snapshot,
      allocatedDuration: row.allocated_minutes ?? row.game_snapshot.allocatedDuration,
      planItemId: row.plan_item_id,
    };
  }
  if (!isRecord(row.game_snapshot) || !isRecord(row.game_snapshot.game)) return null;

  const game = row.game_snapshot.game;
  const items = Array.isArray(row.game_snapshot.items)
    ? row.game_snapshot.items.filter(isRecord).map((item) => ({ ...item, game_id: game.id }))
    : [];
  const mapped = gameFromDatabaseRow({
    ...game,
    game_appearances: [],
    game_items: items,
  } as unknown as DatabaseGameRow);
  if (!mapped) return null;

  return {
    ...mapped,
    source: game.source === "user" ? "custom" : "official",
    allocatedDuration: row.allocated_minutes ?? mapped.duration,
    reason: "저장된 행사 플랜에 포함된 게임이에요.",
    playMode:
      mapped.mode === "personal" || mapped.mode === "team"
        ? mapped.mode
        : eventMode === "personal"
          ? "personal"
          : "team",
    planItemId: row.plan_item_id,
  };
}

function cloudRowToCueSheet(row: CloudPlanRow): SavedCueSheet | null {
  if (!places.includes(row.place as Place)) return null;
  if (row.mode !== "team" && row.mode !== "personal" && row.mode !== "both") return null;
  if (!Number.isFinite(row.people) || !Number.isFinite(row.target_minutes)) return null;

  const local = row.scheduled_for === undefined ? getCueSheet(row.id) : undefined;
  const sameRevision = local?.cloudRevision === row.revision;
  const games = (row.event_plan_games ?? [])
    .sort((left, right) => left.position - right.position)
    .map((game): SavedCueSheetGame | null => {
      const entry = gameFromSnapshot(game, row.mode as RecommendationInput["mode"]);
      const mode =
        game.play_mode ?? (sameRevision && local?.games.find((g) => g.planItemId === game.plan_item_id)?.playMode);
      return entry ? { ...entry, ...(mode ? { playMode: mode } : {}), selectedItemIds: game.selected_item_ids ?? undefined } : null;
    })
    .filter((game): game is SavedCueSheetGame => Boolean(game));
  const teams = Array.isArray(row.teams) ? row.teams.filter(isTeam) : undefined;
  const input: RecommendationInput = {
    place: row.place as Place,
    people: row.people,
    mode: row.mode,
    targetMinutes: row.target_minutes,
    ...(teams?.length ? { teams } : {}),
  };

  return {
    ...input,
    ownerId: row.owner_id,
    archivedAt: row.archived_at ?? undefined,
    scheduledFor: row.scheduled_for ?? (sameRevision ? local?.scheduledFor : undefined),
    id: row.id,
    name: row.name,
    games,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cloudRevision: row.revision,
    ...(eventGroups.includes(row.event_group as EventGroup) ? { eventGroup: row.event_group as EventGroup } : {}),
    ...(row.event_type ? { eventType: row.event_type } : {}),
    ...(Array.isArray(row.event_constraints)
      ? { eventConstraints: row.event_constraints.filter((item): item is string => typeof item === "string") }
      : {}),
    ...(isConditionCompletionState(row.condition_completion_state)
      ? { conditionCompletionState: row.condition_completion_state }
      : {}),
  };
}

function planQuery(includeArchived = false) {
  const query = createSupabaseBrowserClient().from("event_plans").select("*, event_plan_games(*)");
  return includeArchived ? query : query.is("archived_at", null);
}

/** 로그인 계정에 저장된 행사 플랜을 가져옵니다. RLS가 다른 사용자의 행을 자동으로 제외합니다. */
export async function loadCloudCueSheets(includeArchived = false): Promise<SavedCueSheet[]> {
  const { data, error } = await planQuery(includeArchived).order("updated_at", { ascending: false });
  if (error || !data) return [];

  return (data as unknown as CloudPlanRow[])
    .map(cloudRowToCueSheet)
    .filter((cue): cue is SavedCueSheet => Boolean(cue));
}

export async function loadCloudCueSheet(id: string): Promise<SavedCueSheet | null> {
  const { data, error } = await planQuery().eq("id", id).maybeSingle();
  if (error || !data) return null;

  return cloudRowToCueSheet(data as unknown as CloudPlanRow);
}

/** 이 기기에 저장한 큐시트를 로그인 계정에도 복제합니다. */
export async function saveCueSheetToCloud(cue: SavedCueSheet): Promise<CloudSaveResult> {
  const supabase = createSupabaseBrowserClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;
  if (userError || !user) return { status: "signed-out" };

  if (cue.ownerId && cue.ownerId !== user.id) return { status: "failed" };
  const args = {
    p_plan: {
      id: cue.id,
      name: cue.name,
      place: cue.place,
      people: cue.people,
      mode: cue.mode,
      target_minutes: cue.targetMinutes,
      scheduled_for: cue.scheduledFor || null,
      teams: cue.teams ?? [],
      ...(cue.eventGroup ? { event_group: cue.eventGroup } : {}),
      ...(cue.eventType ? { event_type: cue.eventType } : {}),
      ...(cue.eventConstraints ? { event_constraints: cue.eventConstraints } : {}),
      games: cue.games.map((game) => ({
        plan_item_id: game.planItemId,
        game_id: game.id,
        allocated_minutes: game.allocatedDuration,
        play_mode: game.playMode,
        selected_item_ids: game.selectedItemIds ?? null,
      })),
    },
    p_expected_revision: cue.cloudRevision ?? null,
    p_request_id: window.crypto.randomUUID(),
  };
  const custom = cue.games.some(game => game.selectedItemIds);
  let result = await supabase.rpc("save_event_plan_questions", args);
  if (result.error?.code === "PGRST202") {
    if (custom) return { status: "failed" };
    result = await supabase.rpc("save_event_plan_details", args);
  }
  const legacy = result.error?.code === "PGRST202";
  const { data, error } = legacy ? await supabase.rpc("save_event_plan", args) : result;
  if (error || !isRecord(data) || !Number.isInteger(data.revision)) return { status: "failed" };
  return { status: "synced", revision: data.revision as number, ownerId: user.id, legacy };
}

/** 로그인 직전에 기기에만 저장된 플랜도 계정으로 안전하게 옮깁니다. */
export async function syncLocalCueSheetsToCloud(existingCloud?: SavedCueSheet[]) {
  const currentCloud = existingCloud ?? (await loadCloudCueSheets());
  const local = guestPlans();
  const cloudById = new Map(currentCloud.map((cue) => [cue.id, cue]));
  const needsUpload = local.filter((cue) => {
    const cloud = cloudById.get(cue.id);
    return !cloud || cue.updatedAt > cloud.updatedAt;
  });
  const results = await Promise.all(
    needsUpload.map(async (cue) => {
      const cloud = cloudById.get(cue.id);
      const cloudGamesById = new Map<string, SavedCueSheetGame[]>();
      cloud?.games.forEach((game) => {
        const matches = cloudGamesById.get(game.id) ?? [];
        matches.push(game);
        cloudGamesById.set(game.id, matches);
      });
      const candidate = cloud
        ? {
            ...cue,
            cloudRevision: cloud.cloudRevision,
            games: cue.games.map((game) => {
              const match = cloudGamesById.get(game.id)?.shift();
              return match ? { ...game, planItemId: match.planItemId } : game;
            }),
          }
        : cue;
      const result = await saveCueSheetToCloud(candidate);
      if (result.status === "synced") {
        const saved = { ...candidate, cloudRevision: result.revision, ownerId: result.ownerId };
        adoptLocalJournal(saved);
        cacheCueSheet(saved);
      }
      return result;
    }),
  );
  return results.every((result) => result.status === "synced");
}

function assertGuestState(cue: SavedCueSheet) {
  const local = guestPlans(true).find(row => row.id === cue.id);
  if (!local || local.archivedAt !== cue.archivedAt || local.updatedAt !== cue.updatedAt) {
    throw Error("다른 창에서 행사가 변경됐어요. 목록을 새로고침해 주세요.");
  }
}

export async function archivePlan(cue: SavedCueSheet) {
  const archived = { ...cue, archivedAt: new Date().toISOString() };
  if (cue.ownerId || cue.cloudRevision !== undefined) {
    const {data,error} = await createSupabaseBrowserClient().rpc("archive_event_plan", {
      p_event_plan_id: cue.id, p_expected_revision: cue.cloudRevision, p_request_id: crypto.randomUUID(),
    });
    if (error || data?.id !== cue.id || !data.archived_at || !Number.isInteger(data.revision)) {
      throw Error("보관하지 못했어요. 연결 상태를 확인하고 목록을 새로고침해 주세요.");
    }
    archived.archivedAt = data.archived_at;
    archived.cloudRevision = data.revision;
  } else assertGuestState(cue);
  cacheCueSheet(archived);
  return archived;
}

export async function deleteArchivedPlan(cue: SavedCueSheet) {
  if (!cue.archivedAt) throw Error("보관한 행사만 삭제할 수 있어요.");
  if (cue.ownerId || cue.cloudRevision !== undefined) {
    const {data,error} = await createSupabaseBrowserClient().rpc("delete_archived_event_plan", {
      p_event_plan_id: cue.id, p_expected_revision: cue.cloudRevision,
    });
    if (error?.message === "protected_run_history") throw Error("보존 대상 실행 기록이 연결된 행사는 삭제할 수 없어요.");
    if (error?.code === "PGRST202") throw Error("행사 삭제 기능을 사용하려면 서버 DB 업데이트가 필요해요.");
    if (error || data !== cue.id) throw Error("삭제를 확인하지 못했어요. 연결과 보관 상태를 다시 확인해 주세요.");
  } else assertGuestState(cue);
  clearDeviceJournal(cue);
  clearPlaySession(cue.id);
  deleteCueSheet(cue.id);
}

export function mergeCueSheets(cloud: SavedCueSheet[], local: SavedCueSheet[]) {
  const byId = new Map<string, SavedCueSheet>();
  cloud.forEach((cue) => byId.set(cue.id, cue));
  local.forEach((cue) => {
    if (!byId.has(cue.id)) byId.set(cue.id, cue);
  });

  return [...byId.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export async function persistPlan(cue: SavedCueSheet, configured: boolean) {
  const cloud = configured ? await saveCueSheetToCloud(cue) : { status: "signed-out" as const };
  if (cloud.status === "failed" || (cue.cloudRevision !== undefined && cloud.status !== "synced")) {
    throw Error("계정에 저장하지 못했어요. 로그인 상태와 다른 기기의 수정 여부를 확인해 주세요.");
  }
  const saved =
    cloud.status === "synced" ? { ...cue, cloudRevision: cloud.revision, ownerId: cloud.ownerId } : cue;
  if (cloud.status === "synced" && !cue.ownerId) adoptLocalJournal(saved);
  cacheCueSheet(saved);
  return {
    saved,
    message:
      cloud.status !== "synced"
        ? "이 기기에 저장했어요."
        : cloud.legacy
          ? "계정에 저장했어요. 일정과 게임별 진행 방식은 이 기기에만 보관돼요."
          : "계정에 저장했어요.",
  };
}

export async function restorePlan(cue: SavedCueSheet) {
  const restored = { ...cue, archivedAt: undefined };
  if (!cue.ownerId && cue.cloudRevision === undefined) assertGuestState(cue);
  else {
    const { data, error } = await createSupabaseBrowserClient().rpc("restore_event_plan", {
      p_event_plan_id: cue.id,
      p_expected_revision: cue.cloudRevision,
    });
    if (error || !Number.isInteger(data))
      throw Error("복원할 수 없어요. 계정과 데이터베이스 설정을 확인해 주세요.");
    restored.cloudRevision = data;
  }
  cacheCueSheet(restored);
  return restored;
}
