"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { boardSeen } from "@/app/workspace/flow-actions";

/**
 * Keeps the question board current while it's open: every few seconds it says "I'm here" (so the other assessor
 * sees you on the board) and refreshes, so two people looking at it together see each other's changes. It waits
 * while you're typing or choosing, and pauses when the tab is in the background.
 */
export function BoardLive({ caseId, present, seconds = 8 }: { caseId: string; present: boolean; seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const typing = document.activeElement?.matches("input:not([type=radio]):not([type=checkbox]), textarea, select");
      if (present) void boardSeen(caseId).catch(() => {});
      if (!typing) router.refresh();
    };
    if (present) void boardSeen(caseId).catch(() => {});
    const t = window.setInterval(tick, seconds * 1000);
    return () => window.clearInterval(t);
  }, [caseId, present, seconds, router]);
  return null;
}
