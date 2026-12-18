"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CfpPhase } from "@/lib/cfp-bracket";

const LIVE_SECONDS = 30;
const WAITING_SECONDS = 120;

// Reloads the page's data while the playoff is on, so scores and standings
// keep up without a reload: every 30 seconds while a game is being played,
// every 2 minutes until the next one, and not at all once it's over. Each
// reload syncs the scoreboard on the server. Paused while the tab is hidden,
// and refreshed as soon as it's shown again.
export function CfpAutoRefresh({ phase }: { phase: CfpPhase }) {
  const router = useRouter();

  useEffect(() => {
    if (phase === "over") return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(
      refresh,
      (phase === "live" ? LIVE_SECONDS : WAITING_SECONDS) * 1000,
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [phase, router]);

  return null;
}
