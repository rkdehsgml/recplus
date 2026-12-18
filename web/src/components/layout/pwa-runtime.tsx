"use client";

import { syncWork } from "@/lib/admin/game-studio";
import { synchronizeGames } from "@/lib/admin/admin-queue";
import { useEffect, useState } from "react";

/** 배포 환경에서만 서비스 워커를 등록해 개발 중 오래된 번들 캐시를 방지합니다. */
export default function PwaRuntime() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    function syncGames() {
      void syncWork().catch(()=>{});
      void synchronizeGames().catch(() => { /* Retry when this device is ready. */ });
    }
    const retry = window.setInterval(syncGames, 30000);
    window.addEventListener("focus", syncGames);
    function syncConnection() {
      setOnline(navigator.onLine);
      if (navigator.onLine) syncGames();
    }

    syncConnection();
    window.addEventListener("online", syncConnection);
    window.addEventListener("offline", syncConnection);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // 지원하지 않는 환경에서도 기존 웹 흐름은 그대로 이용할 수 있습니다.
      });
    }

    return () => {
      window.clearInterval(retry);
      window.removeEventListener("focus", syncGames);
      window.removeEventListener("online", syncConnection);
      window.removeEventListener("offline", syncConnection);
    };
  }, []);

  if (online) return null;

  if (location.pathname.startsWith("/admin") || location.pathname.startsWith("/offline/")) {
    return <p className="networkNotice" role="status">오프라인 · 저장한 작업본은 연결 후 자동 동기화됩니다. 공개는 온라인에서만 가능합니다.</p>;
  }
  return <p className="networkNotice" role="status">오프라인 모드예요. 이전에 열어둔 행사와 저장된 진행 기록은 계속 사용할 수 있어요.</p>;
}
