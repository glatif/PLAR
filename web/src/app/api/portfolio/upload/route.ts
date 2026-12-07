import type { NextRequest } from "next/server";
import { ACCEPTED, extractText, MAX_BYTES, sniff } from "@/lib/flow/extract";
import { createClient } from "@/lib/supabase/server";
import { kindInfo } from "@/lib/flow/kinds";

/**
 * A student adds a file to their portfolio. multipart/form-data: file, case, kind, title, and optionally doc (to
 * replace), criterion, evidence_no, description. The file goes to the private bucket and its text into the section.
 * Everything runs as the signed-in student: row-level security refuses anyone else, and anything while locked.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const text = (k: string) => String(form?.get(k) ?? "").trim();
  if (!form || !(file instanceof File)) return Response.json({ error: "Choose a file." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Files can be up to 20 MB." }, { status: 400 });
  const data = Buffer.from(await file.arrayBuffer());
  const mime = sniff(data, file.type);
  const kind = text("kind");
  const info = kindInfo[kind];
  if (!info) return Response.json({ error: "That part is no longer in the portfolio." }, { status: 400 });
  // PDF only, except the resume (Word or PDF).
  const ext = mime ? ACCEPTED[mime] : undefined;
  if (kind === "resume" ? ext !== "pdf" && ext !== "docx" : ext !== "pdf") return Response.json({ error: kind === "resume" ? "Resumes must be a Word (.docx) or PDF file." : "Use a PDF file." }, { status: 400 });

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return Response.json({ error: "Sign in again." }, { status: 401 });

  const content = await extractText(data, mime!);
  // Evidence named "07 Project brief.pdf" keeps its number; otherwise it takes the next one.
  const name = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  const numbered = kind === "evidence" ? name.match(/^0*(\d{1,2})[ .]+(.+)$/) : null;
  let number = text("evidence_no") || numbered?.[1] || "";
  if (kind === "evidence" && !number && !text("doc")) {
    const { count } = await db.from("documents").select("id", { count: "exact", head: true }).eq("case_id", text("case")).eq("kind", "evidence");
    number = String((count ?? 0) + 1);
  }
  const fields = {
    title: info.limit === 1 ? info.label : text("title") || numbered?.[2] || name,
    file_name: file.name.slice(0, 160), mime: mime!, bytes: data.length,
    criterion_id: text("criterion") || null, evidence_no: number || null, description: text("description"),
    ...(content || kind !== "evidence" ? { content } : {}),
  };
  let id = text("doc");
  let created = false;
  if (!id) {
    const { data: row, error } = await db.from("documents").insert({ ...fields, case_id: text("case"), kind }).select("id").single();
    if (error) return Response.json({ error: error.code === "22023" ? error.message : "Your portfolio isn't open for changes right now." }, { status: 403 });
    id = row.id;
    created = true;
  }
  const path = `${text("case")}/${id}/${crypto.randomUUID()}.${ext}`;
  const { error: stored } = await db.storage.from("portfolio").upload(path, data, { contentType: mime! });
  if (stored) {
    if (created) await db.from("documents").delete().eq("id", id);
    return Response.json({ error: "The file couldn't be stored. Try again." }, { status: 403 });
  }
  const { data: before } = await db.from("documents").select("file_path").eq("id", id).maybeSingle();
  const { data: saved, error } = await db.from("documents").update({ ...(created ? {} : fields), file_path: path }).eq("id", id).select("id");
  if (error || !saved?.length) {
    await db.storage.from("portfolio").remove([path]);
    return Response.json({ error: error?.code === "22023" ? error.message : "This part is locked while your advisor reads it." }, { status: 403 });
  }
  if (before?.file_path) await db.storage.from("portfolio").remove([before.file_path]);
  return Response.json({ id, words: content ? content.split(/\s+/).length : 0 }, { status: 201 });
}
