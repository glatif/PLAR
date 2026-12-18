# The AI interview: flow, features and status

Last updated 2026-12-16. This page brings together everything about the interview: how the department runs the Discussion of Learning today, how the platform's case flow handles it, the **AI interview lab** we have built, and how the AI interview could join the student's case.

Each section is marked:
- **Fact** (with a source ID from [00-sources.md](00-sources.md));
- **Built** (in the code, with the file);
- **Team decision** (dated, from [project-context.md](project-context.md));
- **Proposal** (needs stakeholder confirmation).

**Status in one line:** the AI interview runs in the **admin-only interview lab, with synthetic data only**. It is not part of any student's case yet. An AI-conducted interview stays **unconfirmed** until the stakeholders answer Q-INT-1 (what form, if any) and Q-INT-2 (recording); AI scoring of learning stays unconfirmed until Q-SCOPE-2.

---

## 1. The Discussion of Learning today (facts)

- **What it is.** "In essence, an oral examination", like an oral thesis defence, run by **two human assessors** [P2-I p.65; P1-B p.11, p.23–24; P2-I p.71].
- **Why it's held** [P1-B p.23]:
  - so the student can reflect further on and expand the portfolio;
  - to check the work is **authentic** and free of integrity problems;
  - to let the student give extra evidence verbally;
  - to let the student show oral communication, which matters most when their writing is weak or their background is oral.
- **Setting.** Zoom or teleconference, and the student may choose **audio only**. An advisor connects the call, introduces everyone and leaves. If the call drops, the advisor reconnects it [P2-I p.67; P1-B p.121].
- **Script** [P1-E]:
  1. Introductions and the land acknowledgement.
  2. The chair confirms the **program plan facts**, which is also the verbal identity check.
  3. The 8 competencies in order, the writer asking first, with a check on time midway.
  4. The wrap-up and the next steps.
- **Conduct.**
  - Acknowledge answers **neutrally**, never "great answer", with no hint of the outcome [P1-B p.37–38].
  - Use probing sparingly, and **don't lead the student** [P1-B p.38, p.43].
  - Accommodate ESL and oral communicators [P1-B p.41–42].
  - If the student is upset, pause and offer to reschedule [P1-B p.38].
  - Strong answers follow STARL [P1-B p.46].
- **Limits.** One Discussion of Learning per student [P2-I p.67]. No new evidence afterwards unless requested through the Director [P1-B p.42]. Both assessors take notes [P1-B p.23; P1-C].
- **AI.** No source mentions AI, recording or transcription of the interview (see [11 §3](11-scope-and-ai-analysis.md#3-ai-powered-multimodal-interviews)).

## 2. The interview in the platform's case flow (built)

This is the human-led interview inside each case (stage `interview` in [19](19-full-flow-plan.md)).

1. **Each assessor writes questions privately.** They type them, or add them from their own "Suggest questions" AI run, with each question tied to a competency or marked General.
   - Database row rules keep each author's questions hidden until **both** assessors have submitted their ratings, which protects independent judgement.
   - Code: `interview_questions` in `supabase/migrations/20261124100000_full_flow_schema.sql`; `Questions` in `web/src/components/flow/views/assessor.tsx`.
2. **The lists merge.** After both submit, each sees one shared list. Either assessor can mark any question **Chosen**; only its author can remove it.
3. **Both press "I'm ready".** The case moves to the interview stage, and the advisor gets a "Book the interview" task.
4. **The advisor books it**, choosing:
   - a future time;
   - a length;
   - the mode: built-in room, Zoom or phone.

   The student, the advisor and the assessors each get a task (`advisor_book_interview`).
5. **On the day,** the advisor confirms identity. The assessors see the chosen questions under each competency and take per-competency notes, which save as they type. Then they mark the interview completed, and final ratings follow.

**Known gaps** (found 2026-12-16; the first three fixed 2026-12-17 by the question board, see [21](21-question-board-and-ai-interview.md)):
- ~~**Clashing choices:** the single shared "Chosen" switch has no agreement step.~~ Each question now has a place (chair, writer, reserve, general, ice-breaker), and both assessors lock.
- ~~**No locked list.**~~ Questions can't change once both have locked (only the office can reopen them, before the interview).
- ~~**General questions go missing** on the Interview tab.~~ Fixed: the Interview tab shows the locked script in order.
- **No room behind the label:** "Built-in interview room" is only a label, with no room in the case flow. New bookings offer Zoom or phone; the AI interview is the built-in option.

## 3. The AI interview lab (built)

**Admin → Interview lab** (`/workspace/admin/interview`). Admins only, **synthetic data only** (team decision 2026-11-26). It tries out **variant I-1** from [11 §3](11-scope-and-ai-analysis.md#possible-variants-to-put-to-the-stakeholders) (AI practice interview) and the building blocks for **I-3** (AI asks, people review).

### 3.1 The flow, step by step

```
Resume ─▶ masked ─▶ AI plans questions ─▶ choose length and voice ─▶ briefing and checks
      ─▶ integrity notice (must tick) ─▶ live AI call (recorded) ─▶ saved
      ─▶ AI grading with the video ─▶ feedback, integrity meters, cost and activity
```

1. **Resume in.** The admin uploads a resume (Word, PDF or text) or uses the sample. Names, emails, phone numbers and addresses are **masked** before anything leaves the server (`web/src/lib/ai/mask.ts`).
2. **AI plans the interview.** `gemini-4-hydrogen`, at the lowest thinking setting, returns:
   - a two-sentence summary;
   - a one-line warm opener;
   - **3–5 open questions**, each with a follow-up, aimed at real experiences and what was learned.

   The plan is kept on the server for one hour, so the browser can't change the instructions.
3. **Length and voice.** Lengths are 2, 5, 10 or 30 minutes, plus 30 seconds for the goodbye. Six voices are offered.
4. **Briefing.** A full-screen page explains the interview:
   - each question is heard and shown on screen;
   - the student answers out loud in their own words;
   - pauses are fine;
   - how long it lasts;
   - that it's recorded;
   - to keep it to themselves.

   It also checks the camera and microphone, with a live level meter, and recommends headphones. If there's no camera, the interview runs audio only.
5. **Integrity notice** (added 2026-12-16). Under the heading **"Keeping the interview fair"**, the notice says the page records:
   - the camera and microphone;
   - keys pressed and mouse clicks on the page;
   - leaving the page, switching tabs or windows, and exiting full screen.

   It also says that AI helps review this, that **a person checks anything it points out and nothing is decided automatically**, and that **nothing outside the browser tab is recorded**. The student must tick *"I understand my video, audio and activity on this page will be recorded and reviewed, and I'll answer on my own, without notes, other people or other screens"* before **I'm ready, begin** works.
6. **The live call.** It runs on **Gemini Live 1** (`gemini-live-1`, since 2026-12-16; previously `gemini-3.8-live`).
   - **The key stays on the server.** The browser gets a **one-use token**, with the model, voice, instructions and tools locked in.
   - **The interviewer speaks first,** within about 3 seconds.
   - **Captions:** each question shows on screen and the captions run as people talk.
   - **Time cues:** a reminder at halfway (calls of 10 minutes or more) and a one-minute warning, then a goodbye, and the call ends on time by itself.
   - **Recording:** the call is recorded **in the browser**: the camera, the student's voice and the interviewer's voice.
7. **Saved.** The plan, the timed transcript, the recording (private `interview-lab` bucket), the token use, the progress notes and the activity log go to `interview_lab_sessions`.
8. **AI grading,** on request: the grader (`gemini-4-hydrogen`) **watches the recording** and reads the resume, the questions, the timed transcript (with the pause before each answer) and the activity log. It returns **practice feedback**, not a PLAR assessment:
   - an overall grade (Strong, Adequate, Thin or Too short to judge) with a reason;
   - a rating and comment per planned question;
   - strengths, gaps and next time;
   - **delivery** (confidence and observable notes, not part of the grade);
   - **integrity signals** (§4).

   The upload to the grader is deleted straight after.
9. **Past interviews.** Each saved interview shows:
   - the recording;
   - the feedback, and a download of the transcript with the feedback;
   - **the live call's cost and token use** (§5);
   - the **progress notes**;
   - the **page activity** log.

   An admin can delete an interview completely.

### 3.2 How the AI interviewer behaves

Its instructions are written from the department's conduct rules [P1-B p.37–38, p.41–43] (`instruction()` in `web/src/lib/interview-lab/plan.ts`):

- **Pace:** warm and brief, one or two sentences a turn, and one question at a time.
- **Follow-ups:** each builds on what was just said: a specific moment, the student's own part, what they understood, and where they've used it since.
- **Neutral acknowledgements only,** such as "Thank you" or "I see". It must never use praise words like "great", "excellent" or "impressive", and must never hint at credit.
- **No leading:** it never answers for the student. Silence is fine, and after a long pause it offers to repeat the question.
- **If the student seems stressed,** it slows down and reassures them.
- **No personal details:** it never asks for them and never says the mask tokens.
- **Language:** it replies in the student's language if they switch.
- **Watch item:** in tests it has said things like "It sounds like that testing method gave you a lot of confidence". That guesses at the student's feelings, and the wording should be tightened.

### 3.3 Remembering long interviews: progress notes and the memory window (built 2026-12-16)

- **The problem.** A live call re-bills the whole conversation so far on every turn (§5). Trimming the oldest talk keeps the cost down, but then the AI forgets which questions were answered early on.
- **Progress notes.** The interviewer has a **silent notepad**, the `note_progress` tool. After each answer it records the question number, its status (answered, in progress or skipped) and a 20-word neutral note, without saying anything.
  - The app replies with **where every planned question stands** ("1. Self-directed project: answered (…) · 2: not asked yet … Still to ask: 2, 3, 4").
  - The AI is told to trust this list and never ask an answered question again. Because a fresh list arrives after every answer, it is always in recent memory.
- **Memory window.** The conversation is trimmed once it reaches **32,000 tokens**, keeping the most recent **16,000**. Audio is about 25 tokens a second, so that is roughly the last 9 to 17 minutes. The instructions and question plan are always kept.
  - Setting: `GEMINI_LIVE_WINDOW="trigger/target"`.
- **Long calls.** Google ends a live connection after about ten minutes. The lab resumes on a new one-use token with Google's resumption handle, so the conversation carries on. This is tested by dropping the connection on purpose.

## 4. Integrity monitoring (built 2026-12-16)

The interview's authenticity purpose [P1-B p.23, p.41] is supported with signals for **a person to check, never a finding** (consistent with "a person decides", team decision 2026-10-22).

### 4.1 What the page logs during the call

Everything is logged with its time from the start of the call, so it lines up with the recording:

- each key press, including combinations like Cmd+C. A modifier key pressed on its own isn't counted;
- copy, cut and paste shortcuts and events;
- clicks: which button, what was clicked, and where on the screen;
- switching tab or window, and coming back;
- leaving and re-entering full screen;
- the pointer leaving the page.

**Limits.** A web page can only see itself. It **cannot** see other apps, other tabs' contents, a phone or a second computer. It knows only that the student left the page, not what they did elsewhere. That is why the camera-based aspects matter most.

### 4.2 Gentle reminders during the call

There is no need to type or click during the interview, so the page reminds the student kindly, without stopping the interview:

| Trigger | Reminder |
|---|---|
| Copy or paste (first time) | "There's nothing to copy or paste in this interview. Just answer out loud, in your own words." |
| 12 key presses within 30 seconds | "No need to type during the interview. You can leave the keyboard be and just talk it through." |
| 8 clicks within 30 seconds (not counting the call's own buttons) | "No need to use the mouse during the interview. Just talk it through: the interviewer is listening." |

- **How it looks:** a small dark card at the top of the screen headed "A quick reminder", with an OK button. It goes after 8 seconds.
- **How often:** at most **one every 45 seconds**, and none once time is up.
- **Logged:** each reminder is recorded ("reminder shown"), so the grader knows whether the behaviour carried on afterwards.

### 4.3 The five integrity aspects, scored 0–5

The grader scores every interview on the same five aspects (`web/src/lib/interview-lab/signals.ts`):

| Aspect | What it looks for |
|---|---|
| **Eye movements** | Eyes moving side to side as if reading, or returning to one spot off-screen while answering. Brief glances while thinking are normal. |
| **Response timing** | Long pauses (over about 8 s) followed by a fluent, complete answer, or delays that line up with leaving the page or typing. |
| **Speech pattern** | A flat, read-aloud rhythm, answers that sound recited or written, or a sudden change of style. |
| **Other people or voices** | Another voice, whispering or prompting, someone else in view, or the student listening before answering. |
| **Screen and keyboard** | From the activity log, by exact time: typing, copy or paste, leaving the page or full screen, and clicks, lined up with the transcript. Activity just before or during an answer weighs most. Activity that carries on after a reminder weighs more. |

- **Scale:**
  - **0:** nothing seen.
  - **1:** one brief, ordinary moment.
  - **2:** a few minor moments, probably innocent.
  - **3:** a repeated pattern worth a look.
  - **4:** strong, repeated signs.
  - **5:** clear and sustained.
- **When an aspect can't be judged** (for example, eyes with no camera), it shows **"Can't tell"** instead of a score.
- **Overall tag:** None seen (all 0–1), Worth a look, or Strong signs (any 4–5).
- **Fairness rules given to the grader:** looking away while thinking, pausing, nervousness, an accent, a second language, a disability or neurodivergence, and cultural habits are **not** signs of cheating. For example, people from oral and Indigenous traditions may pause longer or avoid eye contact out of respect [P1-B p.23, p.41–42]. It must never score on appearance or setting, and it must say so when an innocent reason is likely.
- **How it's shown:**
  - each aspect has a **half-moon meter** (green → amber → red, with a needle), the score, and a one-line reason;
  - a **"Why, and when"** drop-down lists the moments behind the score;
  - **clicking a time plays the recording from that moment**.

## 5. Model, cost and provider choices

### 5.1 Why Gemini Live 1 (decision 2026-12-16, project lead)

Google released Gemini Live 1 and Gemini Live Duplex 1 on 2026-12-16. Compared with 3.8 Live, which the lab used before:

| Model | Status | Fit for the interview |
|---|---|---|
| **Gemini Live 1** (chosen) | Generally available, Google's recommended live model | Same token prices as 3.8 Live, and better at following a script (Google's own figures). Works with the lab as it is. |
| Gemini 3.8 Live | Previous generation; no shutdown date announced | Works, but superseded. |
| Gemini 4 Live | Active | Same prices, faster first response. A budget alternative. |
| Gemini Live Duplex 1 | Released on Google's beta API, English-first | **Not suitable.** It talks over people and adds listening noises ("mm-hmm"), which Google warns can sound like agreement, and a neutral interview can't have that. It bills every connected second (about $0.09/min) and needs a different connection. |

On Google's **paid tier**, data is not used to train models. The lab's key must be on a paid project (CLAUDE.md exception, 2026-11-26).

### 5.2 What a call costs

- **How billing works.** Every time the AI replies, the whole conversation so far is billed again as input. Long calls therefore cost much more than the per-minute prices suggest.
- **Prices:** audio input $3 and audio output $12 per million tokens, at about 25 tokens a second.
- **Video isn't billed during the call.** The camera is only recorded; it is not sent to the live model.
- **Estimates per interview** (AI replying about every 2 minutes):

| Length | Default memory window (before 2026-12-16) | 32k / 16k window (now) |
|---|---|---|
| 60 minutes | ≈ $5.50 | ≈ $2.35 |
| 90 minutes | ≈ $9.30 | ≈ $3.55 |

- **Grading** with the recording adds about $0.55 (60 minutes) or $0.85 (90 minutes) at $1.50 per million tokens, with the video at low resolution.
- **These are estimates.** Every lab call now saves Gemini's own token counts, turn by turn, and shows the cost on the saved interview (`web/src/lib/interview-lab/usage.ts`). A 38-second test call measured about $0.01.
- **Possible discount.** Live 1 lists a 95% discount for repeated content; if it covers the re-billed conversation, costs would drop sharply. The saved counts will show it.
- **Lengths offered.** The lab offers calls of up to 30 minutes for now. Longer lengths are a one-line change once costs are confirmed.

### 5.3 OpenRouter (checked 2026-12-16)

OpenRouter offers Gemini 3.8 Live and Gemini Live 1 through a real-time endpoint, at Google's prices with no markup. It **doesn't suit us yet**:
- it is in **alpha** (early testing) and may change without notice;
- the browser can't connect with a one-use token, so all audio would pass through our server;
- it rejects transcription of the student's speech and sends no transcripts of the AI's;
- sessions end at **30 minutes**;
- it doesn't say how it handles the audio.

We stay on Google directly.

## 6. Privacy and safeguards (built)

- **Keys:**
  - The Gemini key is server-only (`web/.env.local` and the server's runtime settings, never in git).
  - The browser's one-use token expires and locks the model, voice, instructions and tools.
- **Masking:** personal details are masked before the resume goes to AI. The grader refers to "the student", never by name.
- **Storage:** recordings sit in a **private** bucket, opened through one-hour links for admins only. The grader's copy is deleted after grading.
- **Admins only:** every lab page and API checks for the admin role.
- **Synthetic data only.** No real student material goes to the lab (CLAUDE.md working rules).
- **Retention:** no retention period is set yet; it needs the stakeholders' answer to Q-INT-2.

## 7. Bringing the AI interview into the case (proposal; built for synthetic data 2026-12-17)

**Update 2026-12-17:** the project lead decided to build this path, with one change: the ID check is done by AI **with no person approving it** (below 30% confidence the student waits, sees why, and can explain; the advisor reschedules). It is built and tested with synthetic data: [21-question-board-and-ai-interview.md](21-question-board-and-ai-interview.md) §5–7. Still to settle with the department before real students: the questions below. Since later the same day, step 4 is built too: an AI review (`google/gemini-4-hydrogen` through OpenRouter) gives the assessors moments to watch per competency and the five integrity meters, with no ratings ([21](21-question-board-and-ai-interview.md) §6c). A dropped call reconnects, and the identity checks are admin switches (§6a–6b).

Recommended form: **variant I-3, AI asks and assessors review the recording**, with people still making every judgement. It needs Q-INT-1, Q-INT-2 and Q-INT-4 answered first. I-4 (AI asks and AI assesses) is **not** recommended.

1. **Lock the script.** When both assessors press "I'm ready", their chosen questions (per competency, plus General), with follow-ups, become the case's interview script. The General-question bug in §2 is fixed as part of this.
2. **Schedule without back-and-forth.** Instead of the advisor picking a time, the student gets a task: "Take your interview by [date]", with a window of about seven days.
   - The advisor can reopen it, or book a **human interview on Zoom or by phone** for accommodation or if anything fails.
   - The student keeps the audio-only choice [P2-I p.67].
3. **On the student's Interview page:**
   - consent to recording, and the integrity notice;
   - an **ID check**, reusing the identity lab ([17](17-identity-verification.md)): AI assists, the advisor confirms;
   - the full-screen briefing;
   - the live call, built **on the server** from the locked script, the portfolio and the program plan facts.

   The token is tied to that student and case, and there is **one attempt**, matching "one Discussion of Learning" [P2-I p.67]. The advisor can grant another.
4. **After the call.** The recording, transcript, progress notes, activity log and token use are saved on the case. The AI drafts, **for each competency, the moments worth watching** (with times), clearly marked as AI notes and **with no ratings** while Q-SCOPE-2 is open. The integrity meters go to the assessors for a person to check.
5. **The assessors decide.** They watch, write their own notes, can ask for a **short live follow-up call**, mark the interview complete, and give final ratings as today. The report, review and decision are unchanged.

**Before the AI interview can reach real students**, these need settling:
- **Stakeholder answers:** Q-INT-1, Q-INT-2, Q-INT-4 and Q-INT-6.
- **Department sign-off:** the notice and consent wording, the retention period, and the AI provider's terms for real student data (Q-AI-7).
- **Length:** the AI interview should probably run 20–30 minutes rather than the human interview's 90.
- **The notepad answers must come from the server:** the progress list should be built on the server, not by the student's own browser.
- **Wording:** the interviewer's feeling-guessing phrases (§3.2) need tightening.

## 8. Testing

- **`harness/`: `npm run interview-lab`.** It reads the sample resume, then:
  1. checks the masking;
  2. checks the briefing, and that the integrity notice blocks the start until ticked;
  3. starts a 5-minute call, with a spoken answer played in as a fake microphone;
  4. presses a key, clicks and pastes, and checks that the reminder shows;
  5. drops the connection to check that the call resumes;
  6. ends the call, then grades it, checking the five meters;
  7. checks that the token use and page activity were logged;
  8. deletes the interview.

  It costs a few cents. Run it only when needed. Use `PLAR_ADMIN_EMAIL=` with a throwaway synthetic admin (not the seed admin) and delete that admin afterwards. Add `LAB_SHOTS=<folder>` to save screenshots.
- **Last full run:** 2026-12-16, on Gemini Live 1. Every check passed.

## 9. History

| Date | Change |
|---|---|
| 2026-10-22 | The AI interview analysed as unconfirmed; variants I-1 to I-4 put to the stakeholders ([11 §3](11-scope-and-ai-analysis.md#3-ai-powered-multimodal-interviews)). |
| 2026-11-24 | Case flow: assessor questions, "I'm ready", advisor booking, identity confirmation and interview notes ([19](19-full-flow-plan.md)). |
| 2026-11-26 | Interview lab for admins: resume, planned questions, a live AI voice call with captions, then video recording and AI grading with delivery and integrity notes. |
| 2026-12-16 | Gemini Live 1; progress notes and a 32k memory window; token use and cost saved per call; integrity notice with a required tick box; page activity log; gentle reminders; five integrity aspects scored 0–5 on half-moon meters with timed moments. |
