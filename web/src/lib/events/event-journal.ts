/**
 * [행사 준비 메모 & 회차별 진행 기록(일지)]
 * - 행사 전 준비 메모(`overview`)와 실제 진행 완료 후 게임별 결과·점수(`run`)를
 *   큐시트 변경 이력과 분리하여 기기 및 클라우드에 기록합니다.
 */
import type { SavedCueSheet } from "./cuesheets.ts";
import type { GameProgress } from "./play-session.ts";
import { createSupabaseBrowserClient } from "../supabase/client.ts";

export type Overview = { kind: "overview"; memo: string; review: string };
export type Run = {
  kind: "run";
  date: string;
  title: string;
  people: number;
  games: { id: string; name: string; minutes: number; status: GameProgress; review: string }[];
  scores: { name: string; score: number }[];
  review: string;
};
export type JournalEntry = { deviceOnly?: boolean; key: string; revision: number; body: Overview | Run };
export type Journal = { entries: JournalEntry[]; local: boolean };
const prefix = (cue: SavedCueSheet) => `recplus.notes.v1.${cue.ownerId ?? "guest"}.${cue.id}.`;

export function clearDeviceJournal(cue: SavedCueSheet) {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix(cue))) localStorage.removeItem(key);
  }
}

function fromDevice(cue: SavedCueSheet) {
  const entries: JournalEntry[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix(cue))) entries.push(JSON.parse(localStorage.getItem(key)!));
  }
  return entries;
}

// Bind device notes to the account that first saved this guest plan.
// Upload remains explicit: the user must save a note while signed in.
export function adoptLocalJournal(cue: SavedCueSheet) {
  if (!cue.ownerId) return;
  const guest = { ...cue, ownerId: undefined };
  for (const entry of fromDevice(guest)) {
    const target = prefix(cue) + entry.key;
    if (!localStorage.getItem(target)) {
      localStorage.setItem(target, JSON.stringify(entry));
      localStorage.removeItem(prefix(guest) + entry.key);
    }
  }
}

export async function loadJournal(cue: SavedCueSheet): Promise<Journal> {
  const entries = fromDevice(cue);
  if (!cue.ownerId) return { entries, local: true };
  const { data, error } = await createSupabaseBrowserClient()
    .from("event_journal_entries")
    .select("entry_key,revision,body")
    .eq("plan_id", cue.id)
    .eq("owner_id", cue.ownerId);
  if (error?.code === "PGRST205" || error?.code === "42P01") return { entries, local: true };
  if (error) throw Error("기록을 불러오지 못했어요. 연결을 확인해 주세요.");
  const cloud = data.map((row) => ({ key: row.entry_key, revision: row.revision, body: row.body }));
  return {
    entries: [...cloud, ...entries.filter((entry) => !cloud.some((c) => c.key === entry.key))],
    local: false,
  };
}

export async function saveEntry(cue: SavedCueSheet, entry: JournalEntry, local: boolean) {
  const key = prefix(cue) + entry.key;
  if (local) {
    const stored = localStorage.getItem(key);
    if ((stored ? JSON.parse(stored).revision : 0) !== entry.revision)
      throw Error("다른 창에서 기록이 바뀌었어요. 새로고침해 주세요.");
    const next = { ...entry, deviceOnly: true, revision: entry.revision + 1 };
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  }
  const table = createSupabaseBrowserClient().from("event_journal_entries");
  const body = entry.body;
  const write =
    entry.revision && !entry.deviceOnly
      ? table
          .update({ body, revision: entry.revision + 1 })
          .eq("plan_id", cue.id)
          .eq("entry_key", entry.key)
          .eq("revision", entry.revision)
      : table.insert({ plan_id: cue.id, entry_key: entry.key, owner_id: cue.ownerId, body });
  const { data, error } = await write.select("revision").single();
  if (error || !data) throw Error("기록을 저장하지 못했어요. 연결과 다른 기기의 변경사항을 확인해 주세요.");
  if (entry.deviceOnly) localStorage.removeItem(key);
  return { ...entry, deviceOnly: false, revision: data.revision as number };
}

export function runEntry(
  cue: SavedCueSheet,
  progress: GameProgress[],
  scores: Run["scores"],
  key: string,
): JournalEntry {
  return {
    key,
    revision: 0,
    body: {
      kind: "run",
      date: new Date().toISOString(),
      title: cue.name,
      people: cue.people,
      scores,
      review: "",
      games: cue.games.map((g, i) => ({
        id: g.id,
        name: g.name,
        minutes: g.allocatedDuration,
        status: progress[i] ?? "pending",
        review: "",
      })),
    },
  };
}
