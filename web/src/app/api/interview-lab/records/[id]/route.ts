import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Deletes an interview completely: its recording and everything else in its folder, then the record. Admins only. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/interview-lab/records/[id]">) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const db = await createClient();
  const { data: row } = await db.from("interview_lab_sessions").select("id, video_path").eq("id", id).maybeSingle();
  if (!row) return Response.json({ error: "That interview isn't there any more." }, { status: 404 });
  const { data: files } = await db.storage.from("interview-lab").list(id, { limit: 100 });
  const paths = [...new Set([...(row.video_path ? [row.video_path] : []), ...(files ?? []).map((f) => `${id}/${f.name}`)])];
  if (paths.length) {
    const { error: removed } = await db.storage.from("interview-lab").remove(paths);
    if (removed) return Response.json({ error: "The recording couldn't be deleted, so the interview was kept. Try again." }, { status: 500 });
  }
  const { error } = await db.from("interview_lab_sessions").delete().eq("id", id);
  if (error) return Response.json({ error: "The record couldn't be deleted. Try again." }, { status: 500 });
  return Response.json({ ok: true, files: paths.length });
}
