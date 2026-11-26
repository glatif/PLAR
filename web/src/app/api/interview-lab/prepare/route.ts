import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { extractText, MAX_BYTES, sniff } from "@/lib/flow/extract";
import { geminiReady, makePlan } from "@/lib/interview-lab/plan";

/** Reads a resume (an upload, or the case study's sample) and plans the conversation. Admins only. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  if (!geminiReady()) return Response.json({ error: "There's no Gemini key on this server yet." }, { status: 503 });
  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "Choose a resume." }, { status: 400 });
  const file = form.get("file");
  let text = "";
  if (form.get("sample") === "1") {
    const data = await readFile(join(process.cwd(), "test-files", "1-student", "Resume.docx"));
    text = await extractText(data, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  } else if (file instanceof File) {
    if (file.size > MAX_BYTES) return Response.json({ error: "Resumes can be up to 20 MB." }, { status: 400 });
    const data = Buffer.from(await file.arrayBuffer());
    const mime = sniff(data, file.type);
    if (!mime || !["application/pdf", "text/plain", "text/markdown"].includes(mime) && !mime.includes("wordprocessingml")) return Response.json({ error: "Use a Word (.docx), PDF or text file." }, { status: 400 });
    text = await extractText(data, mime);
  }
  if (text.trim().length < 80) return Response.json({ error: "That resume has too little text to read. Try a Word or PDF file with selectable text." }, { status: 400 });
  try {
    const plan = await makePlan(text, String(form.get("name") ?? ""), form.get("sample") === "1" ? "Alex Morgan’s resume (sample)" : file instanceof File ? file.name : "");
    return Response.json({ id: plan.id, summary: plan.summary, opener: plan.opener, questions: plan.questions, sent: plan.sent, masked: plan.masked, ms: plan.ms });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return Response.json({ error: /quota|429|RESOURCE_EXHAUSTED/i.test(msg) ? "The Gemini key has run out of quota. Check its limits in Google AI Studio." : /API key|401|403|PERMISSION/i.test(msg) ? "The Gemini key was refused." : "Reading the resume didn't work. Try again." }, { status: 502 });
  }
}
