import Link from "next/link";
import { Bell } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** How many tasks are waiting on you. Opens your overview. */
export async function TaskBell() {
  const viewer = await getViewer();
  if (!viewer) return null;
  const { count } = await (await createClient()).from("tasks").select("id", { count: "exact", head: true }).eq("assignee_id", viewer.id).not("status", "in", "(done,waiting)");
  return (
    <Link href="/workspace" aria-label={`${count ?? 0} tasks waiting on you`} className="relative flex size-9 items-center justify-center rounded-full text-label-2 transition-colors hover:bg-fill-1 hover:text-label">
      <Bell aria-hidden className="size-[18px]" />
      {count ? <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-none text-on-accent">{count}</span> : null}
    </Link>
  );
}
