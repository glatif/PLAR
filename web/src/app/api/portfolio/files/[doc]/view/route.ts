import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DOCX } from "@/lib/flow/files";
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** A Word file as a readable page, for the in-browser viewer (shown in a sandboxed frame: no scripts, no outside requests). */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/portfolio/files/[doc]/view">) {
  const { doc } = await ctx.params;
  const missing = () => Response.json({ error: "Not found" }, { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(doc)) return missing();
  const db = await createClient();
  const { data: row } = await db.from("documents").select("file_path, file_name, mime").eq("id", doc).maybeSingle();
  if (!row?.file_path || row.mime !== DOCX) return missing();
  const { data } = await db.storage.from("portfolio").download(row.file_path);
  if (!data) return missing();
  const mammoth = (await import("mammoth")).default;
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(await data.arrayBuffer()) });
  return new Response(page(row.file_name ?? "Document", value), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}"><title>${esc(title)}</title>
<style>
html{background:#efede9}body{margin:0;padding:28px 16px 48px;color:#1d1d1f;font:15px/1.6 Geist,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{box-sizing:border-box;max-width:816px;min-height:1056px;margin:0 auto;background:#fff;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,.06),0 10px 30px rgba(0,0,0,.08);padding:64px 72px}
h1,h2,h3,h4{font-family:Lora,Georgia,"Times New Roman",serif;font-weight:600;letter-spacing:-.015em;line-height:1.25;margin:1.4em 0 .45em}
h1{font-size:28px;margin-top:0}h2{font-size:20px;padding-bottom:4px;border-bottom:1px solid #e5e2dc}h3{font-size:16.5px}h4{font-size:15px}
p{margin:0 0 .7em}ul,ol{margin:0 0 .9em;padding-left:1.35em}li{margin:.2em 0}strong{font-weight:600}a{color:#a8470b}
table{border-collapse:collapse;width:100%;margin:0 0 1em;font-size:14px}td,th{border:1px solid #e5e2dc;padding:6px 9px;vertical-align:top;text-align:left}th{background:#faf9f7}
img{max-width:100%;height:auto}
@media (max-width:700px){body{padding:12px 8px 28px}main{padding:28px 22px;min-height:0}}
</style><main>${body || "<p><em>This file has no text to show.</em></p>"}</main></html>`;
}
