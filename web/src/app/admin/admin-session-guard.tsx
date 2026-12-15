"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type AdminSessionGuardProps = {
  children: React.ReactNode;
};

export default function AdminSessionGuard({ children }: AdminSessionGuardProps) {
  const router = useRouter();
  const [sessionActive, setSessionActive] = useState(true);

  const leaveAdmin = useCallback(() => {
    setSessionActive(false);
    router.replace("/");
    router.refresh();
  }, [router]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let active = true;

    async function confirmAdminSession() {
      // Keep an already authorized workspace mounted during a connection loss.
      // A real sign-out still goes through the auth listener below.
      if (!navigator.onLine) return;
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        if (active && navigator.onLine && !userError?.name.includes("Retryable")) leaveAdmin();
        return;
      }

      const { data: role, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id)
        .maybeSingle();

      if (roleError && (!navigator.onLine || !roleError.code)) return;
      if (active && (roleError || role?.role !== "admin")) leaveAdmin();
    }

    void confirmAdminSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session && active) {
        leaveAdmin();
        return;
      }

      if (session) setTimeout(() => { if (active) void confirmAdminSession(); }, 0);
    });

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void confirmAdminSession();
    }

    window.addEventListener("focus", handleVisibilityChange);
    window.addEventListener("online", handleVisibilityChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      window.removeEventListener("focus", handleVisibilityChange);
      window.removeEventListener("online", handleVisibilityChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [leaveAdmin]);

  if (!sessionActive) {
    return <main aria-live="polite" style={{ minHeight: "70vh" }} />;
  }

  return children;
}
