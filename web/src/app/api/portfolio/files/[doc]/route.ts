import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens one portfolio file, as the signed-in person: only people on the case can read it. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/portfolio/files/[doc]">) {
  const { doc } = await ctx.params;
  const missing = () => Response.json({ error: "Not found" }, { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(doc)) return missing();
  const db = await createClient();
  const { data: row } = await db.from("documents").select("file_path, file_name, mime").eq("id", doc).maybeSingle();
  if (!row?.file_path) return missing();
  const { data } = await db.storage.from("portfolio").download(row.file_path);
  if (!data) return missing();
  const name = (row.file_name ?? "file").replace(/[^\w. -]/g, "_");
  // Only types a browser shows safely open inline; everything else downloads.
  const inline = ["application/pdf", "image/png", "image/jpeg"].includes(row.mime ?? "");
  return new Response(await data.arrayBuffer(), {
    headers: { "Content-Type": inline ? row.mime! : "application/octet-stream", "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
