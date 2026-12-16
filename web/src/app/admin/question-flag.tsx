"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./question-flag.module.css";

type Props = {
  game: { id: string; name: string; updated_at: string; moderation_status: string; flagged: boolean | null };
  refresh: () => Promise<void> | void;
  disabled?: boolean;
};

export default function QuestionFlag({game, refresh, disabled}: Props) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function save(flag: boolean, hide = false) {
    if (busy || game.flagged === null) return;
    if (hide && !window.confirm(`“${game.name}”을 문항 부족으로 표시하고 비공개 개발 중으로 전환할까요? 다시 공개하려면 작업실에서 공개하기를 눌러주세요.`)) return;
    setBusy(true);
    setError("");
    try {
      const {data,error} = await createSupabaseBrowserClient().rpc("set_question_flag", {
        p_game:game.id, p_expected:game.updated_at, p_previous:game.flagged, p_flag:flag, p_hide:hide,
      });
      if (error || data !== flag) {
        setError(error?.message === "flag_conflict" ? "다른 변경이 있어요. 새로고침 후 확인해 주세요." : "저장하지 못했어요. 연결과 관리자 권한을 확인하세요.");
        return;
      }
      await refresh();
    } finally { setBusy(false); }
  }
  if (game.flagged === null) return <small>문항 부족 표시를 불러올 수 없어요. DB 업데이트와 연결을 확인하세요.</small>;
  return <div className={styles.flags}>
    <button type="button" disabled={busy || disabled} aria-pressed={game.flagged}
      onClick={() => void save(!game.flagged)}>{game.flagged ? "✓ 문항 부족 · 해제" : "문항 부족 표시"}</button>
    {game.moderation_status === "published" && <button type="button" disabled={busy || disabled}
      onClick={() => void save(true,true)}>{game.flagged ? "비공개로 전환" : "부족 표시 + 비공개"}</button>}
    <small>표시만 변경하면 공개 상태는 유지돼요.</small>
    {error && <span role="alert">{error}</span>}
  </div>;
}
