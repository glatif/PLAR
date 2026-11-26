import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { testFiles, testZip } from "@/content/test-files";

/** Downloads one of the case-study files (synthetic) for manual testing. Admins only. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/test-files/[...path]">) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  const path = (await ctx.params).path.join("/");
  // Only names on the list: nothing else on disk can be reached.
  if (path !== testZip.path && !testFiles.some((f) => f.path === path)) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await readFile(join(process.cwd(), "test-files", path));
  const type = path.endsWith(".pdf") ? "application/pdf" : path.endsWith(".zip") ? "application/zip" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const name = path.split("/").at(-1)!;
  return new Response(body, {
    headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
