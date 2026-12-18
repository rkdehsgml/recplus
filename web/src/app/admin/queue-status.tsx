"use client";

import { useEffect, useState } from "react";
import { pendingGames, queueChanged, synchronizeGames } from "@/lib/admin/admin-queue";
import styles from "./queue-status.module.css";

export default function QueueStatus({ owner }: { owner: string }) {
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof pendingGames>> | null>(null);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    function refresh() {
      pendingGames(owner).then(rows => {
        if (active) setEntries(rows);
      }).catch(() => { if (active) setMessage("기기 저장소를 확인해 주세요."); });
    }
    function sync() {
      void synchronizeGames().catch(() => { if (active) setMessage("연결 후 다시 시도하세요."); });
    }
    refresh();
    sync();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready.then(registration => {
        const channel = new MessageChannel();
        channel.port1.onmessage = event => { if (active) setReady(event.data === true); };
        registration.active?.postMessage("prepare-editor", [channel.port2]);
      });
    }
    const poll = window.setInterval(refresh, 10000);
    window.addEventListener(queueChanged, refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", sync);
    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener(queueChanged, refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", sync);
    };
  }, [owner]);

  async function retry(id: string) {
    setMessage("동기화 중…");
    try {
      await synchronizeGames(id);
      const rows = await pendingGames(owner);
      setMessage(rows.some(row => row.request.p_game.id === id) ? "연결과 로그인 상태를 확인해 주세요." : "서버에 저장했어요.");
    } catch {
      setMessage("등록 요청이 기기에 남아 있어요. 다시 시도하세요.");
    }
  }

  return <aside className={styles.panel} aria-live="polite">
    <strong>{entries ? entries.length ? `신규 게임 등록 대기 ${entries.length}건` : "신규 게임 등록 대기 없음" : "기기 저장소 확인 중…"}</strong>
    <span>{ready ? "오프라인 등록 준비 완료" : "오프라인 등록 화면 준비 중"}</span>
    {entries?.map(({ request, failure }) => <div key={request.p_game.id}>
      {request.p_game.name} · {failure ?? "연결 후 자동 전송"}
      <button type="button" onClick={() => void retry(request.p_game.id)}>다시 시도</button>
    </div>)}
    {message && <div>{message}</div>}
  </aside>;
}
