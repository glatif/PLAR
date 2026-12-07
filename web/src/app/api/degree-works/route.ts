import type { NextRequest } from "next/server";
import { extractText, MAX_BYTES, sniff } from "@/lib/flow/extract";
import { createClient } from "@/lib/supabase/server";

// The student's Degree Works audit, added by their advisor at the credit-room check. The file goes to the
// private bucket under <case>/degree-works/, and its text onto the case for the AI credit-room check.
// Everything runs as the signed-in advisor: storage policies and the database function refuse anyone else.

const TYPES: Record<string, string> = { "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "text/plain": "txt" };
const isId = (v: string) => /^[0-9a-f-]{36}$/.test(v);

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const caseId = String(form?.get("case") ?? "");
  if (!form || !(file instanceof File) || !isId(caseId)) return Response.json({ error: "Choose a file." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Files can be up to 20 MB." }, { status: 400 });
  const data = Buffer.from(await file.arrayBuffer());
  const mime = sniff(data, file.type);
  if (!mime || !TYPES[mime]) return Response.json({ error: "Use the PDF from Degree Works (a Word or text file works too)." }, { status: 400 });

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return Response.json({ error: "Sign in again." }, { status: 401 });

  const text = (await extractText(data, mime)) ?? "";
  if (text.trim().length < 40) return Response.json({ error: "No text could be read from that file. Save the audit from Degree Works as a PDF and try again." }, { status: 400 });
  const path = `${caseId}/degree-works/${crypto.randomUUID()}.${TYPES[mime]}`;
  const { error: stored } = await db.storage.from("portfolio").upload(path, data, { contentType: mime });
  if (stored) return Response.json({ error: "Only the student's advisor can add their Degree Works audit." }, { status: 403 });
  const { data: old, error } = await db.rpc("advisor_set_degree_works", { p_case: caseId, p_path: path, p_name: file.name.slice(0, 160), p_text: text });
  if (error) {
    await db.storage.from("portfolio").remove([path]);
    return Response.json({ error: ["22023", "42501", "55000"].includes(error.code ?? "") ? error.message : "That didn't work. Try again." }, { status: 403 });
  }
  if (old) await db.storage.from("portfolio").remove([old]);
  return Response.json({ words: text.split(/\s+/).length }, { status: 201 });
}

/** Opens the audit, for anyone who can see the case. */
export async function GET(request: NextRequest) {
  const caseId = request.nextUrl.searchParams.get("case") ?? "";
  const missing = () => Response.json({ error: "Not found" }, { status: 404 });
  if (!isId(caseId)) return missing();
  const db = await createClient();
  const { data: row } = await db.from("cases").select("degree_works_path, degree_works_name").eq("id", caseId).maybeSingle();
  if (!row?.degree_works_path) return missing();
  const { data } = await db.storage.from("portfolio").download(row.degree_works_path);
  if (!data) return missing();
  const pdf = row.degree_works_path.endsWith(".pdf");
  const name = (row.degree_works_name ?? "degree-works").replace(/[^\w. -]/g, "_");
  return new Response(await data.arrayBuffer(), {
    headers: { "Content-Type": pdf ? "application/pdf" : "application/octet-stream", "Content-Disposition": `${pdf ? "inline" : "attachment"}; filename="${name}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
