import { InterviewLab, type SavedRecord } from "@/components/flow/interview-lab";
import { PageHeader } from "@/components/flow/ui";
import { geminiReady, LENGTHS, LIVE_MODEL, VOICES } from "@/lib/interview-lab/plan";
import { createClient } from "@/lib/supabase/server";

export async function AdminInterviewLab() {
  const db = await createClient();
  const { data } = await db.from("interview_lab_sessions").select("id, created_at, resume_label, summary, questions, voice, live_model, transcript, talked_seconds, video_path, video_type, video_bytes, grade, graded_at, created_by, usage, progress, activity").order("created_at", { ascending: false }).limit(100);
  const rows = data ?? [];
  // Links to the recordings, good for an hour (the bucket is private).
  const paths = rows.flatMap((r) => (r.video_path ? [r.video_path] : []));
  const { data: signed } = paths.length ? await db.storage.from("interview-lab").createSignedUrls(paths, 3600) : { data: [] };
  const urls = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));
  const ids = [...new Set(rows.map((r) => r.created_by).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const records: SavedRecord[] = rows.map((r) => ({
    id: r.id, at: r.created_at, label: r.resume_label, summary: r.summary, questions: r.questions as SavedRecord["questions"], voice: r.voice, model: r.live_model,
    lines: r.transcript as SavedRecord["lines"], talked: Number(r.talked_seconds), video: r.video_path ? (urls.get(r.video_path) ?? null) : null, videoType: r.video_type, videoBytes: r.video_bytes,
    grade: (r.grade as SavedRecord["grade"]) ?? null, usage: (r.usage as SavedRecord["usage"]) ?? null, progress: (r.progress as SavedRecord["progress"]) ?? [], activity: (r.activity as SavedRecord["activity"]) ?? [], by: people?.find((p) => p.id === r.created_by)?.full_name ?? null,
  }));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Interview lab" title="Interview lab" lead="Give a resume, and AI plans questions that draw out real experiences. Then talk it through on camera with a live AI voice, for 2 to 30 minutes, and have it graded." />
      <InterviewLab voices={[...VOICES]} ready={geminiReady()} model={LIVE_MODEL} records={records} lengths={LENGTHS} />
    </div>
  );
}
