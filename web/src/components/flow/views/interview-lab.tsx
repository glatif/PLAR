import { InterviewLab } from "@/components/flow/interview-lab";
import { Note, PageHeader } from "@/components/flow/ui";
import { geminiReady, LIVE_MODEL, PLAN_MODEL, TALK_SECONDS, VOICES } from "@/lib/interview-lab/plan";

export async function AdminInterviewLab() {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Interview lab" title="Interview lab" lead={`Give a resume, and AI plans questions that draw out real experiences. Then talk it through out loud for ${TALK_SECONDS / 60} minutes with a live voice.`} />
      <Note tone="warning">A test for the team, not part of any case. <strong>Synthetic resumes only</strong>, such as the case study&rsquo;s. The resume is read by {PLAN_MODEL} with personal details taken out, but the conversation&rsquo;s audio goes to Google&rsquo;s {LIVE_MODEL} as it is spoken. Nothing is saved.</Note>
      <InterviewLab voices={[...VOICES]} ready={geminiReady()} model={LIVE_MODEL} />
    </div>
  );
}
