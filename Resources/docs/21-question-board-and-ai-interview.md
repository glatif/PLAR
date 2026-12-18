# Agreeing the questions, and the student's AI interview

**Status:** design agreed with the project lead on 2026-12-17, and built the same day (see §7). It covers two steps of the case flow:

1. **The question board:** the assessors agree the final interview questions after rating privately.
2. **The student's AI interview:** the advisor sets it up, the student checks their ID and takes the interview from their portal, and the assessors review it.

AI-conducted interviews are still **unconfirmed** with the department (Q-INT-1, Q-INT-4, Q-INT-6, Q-SCOPE-2). The team built this with **synthetic data only** to show how it would work (project lead, 2026-12-17). The human interview by Zoom or phone stays available on every case.

## 1. What the department's documents say

**The pre-interview meeting (Step 3)**
- After rating privately, assessors are "strongly advised" to swap preliminary ratings, proposed questions and award estimates [P1-B p.12–13, p.21–22]. A common format is a question-exchange document, set out by competency [P1-B p.21].
- They then meet to share overall impressions, preliminary ratings and the award estimate. "Initial consensus is not expected" [P1-B p.22–23].
- They go through the questions to remove redundancy, cover breadth and depth, pitch each question at the right level, and target gaps against the rubric [P1-B p.22].
- They finish with **one chair question and one writer question per competency**, plus questions held in reserve [P1-B p.23; P1-C].
- They agree roles (chair and writer) [P1-A step 3] and the ice-breaker [P1-C header].
- The question bank is a suggestion list only [P1-D introduction].
- Disagreements after the interview go to the Director [P1-B p.24]. The documents say nothing about disagreements over questions.

**Setting up the interview (Steps 5.1–5.4 of the student journey)**
- Each month the PLAR office polls assessors' availability. Interviews are held in weekday business-hours blocks [P1-B p.18].
- **Interview Letter 1** asks the student for their availability. A booking coordinator (an advisor) is copied and then proposes a date and time [P1-B p.119–120].
- The interview is "typically set within 3 weeks" of approval, working around the student's schedule [P2-I p.67].
- **Interview Letter 2**, the day before, explains how the call will be connected [P1-B p.121].
- On the day, the advisor calls the student, connects the assessors, introduces everyone and leaves. The student may choose video or audio only [P2-I p.67; P1-B p.121].
- There is one Discussion of Learning per student [P2-I p.67].
- A student without internet or technology gets help from the advisors [P2-I p.67].

## 2. Decisions (project lead, 2026-12-17)

**The question board**
- **A shared board, worked on separately first.** It is the same page whether they use it alone or together, and they can open it at any time, before or after a planned meeting.
- **Meeting time:** either assessor can plan one on the platform and can paste a meeting link (Zoom, Teams or anything else). The link is optional. **No video calling of our own.**
- **Agenda:** the board follows the meeting's order: impressions and estimates, ratings, questions per competency, general questions and the ice-breaker, roles, then lock.
- **Locking:** each assessor locks the final questions. The board shows who has locked, and "Both assessors locked the questions" once both have.
- **Deadline:** the prep deadline defaults to **two weeks** after both have rated. An admin can change every deadline on one page.
- **Disagreements:** the **Manager or the Director** settles them.

**The student's interview**
- **Who sets it up:** the advisor (the booking coordinator in the documents), as now.
- **How the student gets in:** a button on their portal opens the interview.
- **Who conducts it:** the AI interviewer asks the questions the assessors locked.
- **The ID check:** done by AI, with **no person proctoring or approving it**.
  - If the AI's confidence that it's the same person is **below 30%**, the student is asked to wait, is shown why, and can send an explanation. The interview is then rescheduled.
  - A **physical** photo ID is required. A digital ID (on a phone or screen) is **not accepted**, and the AI is told so.
- **Data kept from the ID:** only what the check needs: name, ID type, date of birth and ID number. Nothing else on the card (eye colour, height, weight, address and so on) is read into or kept by the system.

## 3. The question board (design)

The board is the **Compare and prepare** tab. It opens to both assessors once both have submitted their ratings, and it is the "meeting page".

**On the board, in agenda order**
1. **Impressions and first estimates:** each assessor's overall note and credit estimate, side by side.
2. **Ratings:** both sets of ratings side by side, with differences marked.
3. **Questions for each competency.** Each question can be set as the **chair's question**, the **writer's question**, **reserve**, or left out. Each competency takes one chair question and one writer question; choosing a new one moves the old one to reserve. Either assessor can add a question, and AI suggestions stay available.
4. **General questions and the ice-breaker:** questions not tied to a competency, plus one ice-breaker.
5. **Roles:** the chair and writer the office assigned. To swap them, the assessors ask the office (Manager), who already can.
6. **Talk it through:** a running thread of comments on the board, with names and times, for the work done separately.
7. **Lock the final questions.**

**Flagging.** Either assessor can mark a question **"To discuss"**. Flags show at the top of the board, so a meeting can go straight to them.

**The meeting card**
- Either assessor plans a time and can add a meeting link and a note. The other assessor gets a task to look at it.
- The time can be changed or cleared at any time. Each change is logged on the case.
- An **"Add to calendar"** file (.ics) works with Outlook, Google Calendar or Apple Calendar.
- **No meeting is needed** if everything is settled on the board.
- While the board is open, it refreshes itself every few seconds, so two people looking at it together see each other's changes. It shows who else has the board open.

**Locking (both keys)**
- Each assessor presses **Lock the final questions**. The board shows "Locked by [name]", and the other assessor gets a task.
- If anything changes after one assessor has locked (a question, its place, or a flag), **that lock is undone** and the assessor is told why. This way both have locked the same set of questions.
- When both have locked, the board reads **"Both assessors locked the questions"**. The questions can no longer be changed, the case moves to the interview step, and the advisor gets the task to set up the interview.
- **Lock checks:** a warning shows (it doesn't block) if a competency has no chair or writer question, or a question is still flagged "To discuss".

**Settling a disagreement**
- Either assessor can press **Ask the office to settle this**, with a reason. Everyone who holds the new **Settle disagreements** step gets a task. By default that is the Manager and the Director (Admin → Workflow).
- The person settling sees the same board on the case's **Questions** tab. They can set questions and write a note, then **Settle and lock**. That locks for both assessors and records the decision with their name.
- The office can also settle a case **without being asked**, for example when the prep deadline has passed.

## 4. Other cases and how they're handled

| Situation | What happens |
|---|---|
| One assessor locks, the other keeps editing | The first lock is undone, with a note, so the final set is the one both locked |
| The deadline passes | The prep task shows as overdue, and the case shows "Prep overdue" to the office, who can nudge the assessors or settle it |
| An assessor is replaced during prep | Existing rule: a newcomer must rate first. Both locks and any planned meeting are cleared. Questions written by the person leaving stay on the board |
| The meeting can't happen | Either assessor changes or clears the time. The board still works without a meeting |
| A competency has no questions | A warning before locking. The AI interviewer still covers it, using the competency's description |
| Locked by mistake | Before the interview starts, the office can **reopen the questions**: the locks are cleared, the case goes back to prep, and any interview set up is cancelled |
| The assessors settle it themselves after asking the office | Locking by both closes the request |

## 5. The student's AI interview (design)

**Setting it up (advisor)**
- After both assessors lock, the advisor's task is **Set up the interview**, with two choices:
  - **AI interview (default):** the advisor sets the length and how many days the student has. The default window is the interview-window deadline (7 days). The student gets the task "Take your interview by [date]".
  - **Human interview, as now:** Zoom or phone at a time the advisor books, with the advisor confirming identity. This is the fallback for accommodation, a student without the right technology, or a student's choice.
- The advisor can reopen or extend the window, or switch to a human interview, at any time before the interview is completed.

**On the student's portal: Interview**

The student goes through these steps in order:
1. **When.** The window and a **Start my interview** button. Outside the window, the button explains why it's unavailable.
2. **Before you start.** A quiet room, a camera and microphone, and the **physical photo ID card in hand**. Digital IDs on a phone or screen are not accepted.
3. **The ID check.** The camera takes a face photo, then a photo of the front of the ID card held up to the camera. AI compares the two and reads only the fields listed in §2.
   - **Passed** (same-person confidence 30% or more, a physical card, and the name matches the student's name on file): the student continues.
   - **Not passed:** the screen says why, in plain words, for example "The ID appears to be shown on a screen" or "The photo on the ID couldn't be compared with your face".
     - The student can **retake the photos** (three tries in all).
     - The student can also **write an explanation and ask to reschedule**. The window closes, and the advisor gets a task with the explanation and the check results. The advisor reopens the window (a new try) or books a human interview.
   - The photos are **not kept**: only the result is saved, made up of the fields in §2, the confidence, the reasons and the model.
4. **The integrity notice**, ticked before starting. It is the same as in the interview lab, covering the recording and the activity on the page.
5. **The interview.** The AI interviewer asks the **locked script**:
   - the ice-breaker first;
   - for each competency, the writer's question and the chair's question, with follow-ups;
   - general questions;
   - reserve questions only if there's time.

   It runs on the server-made plan: the student's browser never sees or changes the instructions. The length is the one the advisor chose. The same progress notes, memory window, reminders and activity log apply as in the lab.
6. **Done.** "Thank you. Your assessors will review your interview." The student does **not** see any AI feedback.

**One attempt.** Once the interview starts it counts as the one Discussion of Learning [P2-I p.67]. If the connection fails part-way, what was recorded is kept. The advisor can then open a new attempt (the assessors see both).

**After the interview (assessors)**
- The Interview tab shows the recording, the timed transcript, the AI's progress notes, the activity tally and the ID check result.
- The assessors watch it and take notes per competency, as now, then mark the interview completed.
- No AI ratings (Q-SCOPE-2). Since later on 2026-12-17, an AI review gives the assessors moments to watch and the five integrity meters, for a person to check (§6c).

## 6. The ID check prompt (data minimisation)

The model is told:
- what to compare;
- that it must return **only** the document type, the full name as printed, the date of birth and the ID number;
- that it must not transcribe anything else on the card (address, physical description such as eye colour, height and weight, signatures, barcodes, the back of the card);
- that a card shown on a phone, tablet or computer screen, a printout or photocopy, or a photo of a photo is **not a physical ID**. It sets a flag for this, and gives a reason.

The server keeps the ID number **masked to its last four characters**. That's enough to tell two IDs apart, and it doesn't hold a full government ID number. The other fields are kept as read. The 30% threshold and the three tries can be changed in the code (`web/src/lib/interview/id-check.ts`).

## 6a. Identity checks, switched by an admin (2026-12-17, later the same day)

The project lead asked whether the check matches the name and face throughout. It didn't fully, so three checks now exist. Each can be switched on or off on **Admin → AI settings → Student interview: identity checks**. **All three are off by default** for testing with demo accounts that have no real photo ID.

| Check | When it's on |
|---|---|
| **Photo ID** ("Enforce the photo ID check") | **The photos are always taken and checked** (decision later on 2026-12-17): a face photo, then the physical ID, checked by AI. **On:** a non-physical card or a face match below 30% stops the student, with the reasons, retakes and "explain and reschedule". **Off:** the result is kept for staff, marked "not enforced" (with what the AI concluded), but the student sees no score or reasons and goes on to the interview whatever the result. |
| **Name on the ID** | The name on the card must match the student's **legal name** on the account, or the name in their original request. It no longer uses a preferred name. If the account and request names differ, staff see both. Needs the photo ID check on. |
| **Same person throughout** | A face photo is taken at the start. During the call, a camera still is taken about 20 seconds in and then every 5 minutes. AI compares each still with the face photo. Below 30% is flagged for the assessors with its time; **the call is never stopped**. The face photo is deleted about 20 seconds after the interview is saved. |

**With the photo ID check off**, the student still takes both photos; after the check they see "Thank you: your photos are taken" and go on. The case records "Photo ID taken; AI check not enforced (turned off by an admin): NN% match". The switches are on **Admin → AI settings** (`/workspace/admin/ai`), in the panel "Student interview: identity checks". Database: `20261217150000_id_check_not_enforced.sql`. Database: `20261217140000_interview_checks.sql`, test `014_interview_checks.test.sql`.

## 6b. When the connection drops (2026-12-17)

A test call ended 45 seconds in. The voice service's connection dropped before it had sent a resume point, and the call was saved as the student's one interview. Now:
- **Reconnecting:** the call shows "Reconnecting…" and tries five times over about half a minute, while the time keeps running. It resumes from the voice service's resume point if there is one. If not, it starts a fresh session, told where the interview stands so it carries on rather than starting over. Each drop and reconnection is logged in the page activity.
- **If it can't reconnect** (or the page is closed mid-call), the call is kept as **cut off**, not taken, with what was recorded.
  - **Within the first 3 minutes:** the student can simply **start again** (twice at most). An ID check that passed in the last 2 hours carries over.
  - **Later than that:** the advisor gets a task to watch what was recorded and reopen it.
- Database: `20261217160000_interview_cut_off.sql`, test `015_interview_cut_off.test.sql`. `harness`: `npm run ai-interview -- --drop` forces a drop (development only).

## 6c. AI review for the assessors (2026-12-17)

The project lead asked for AI feedback on the student's interview, with the integrity meters, on the case. This was built the same day.
- **When it runs:** as soon as the student finishes, the server sends the joined recording, the timed transcript and the page activity to **`google/gemini-4-hydrogen` through OpenRouter**. It only uses providers that don't keep the data. Assessors can also press **Run again**.
- **What it returns:**
  - a short summary;
  - for each competency (or learning outcome): Discussed, Briefly or Not reached, with a note and the **moments worth watching**;
  - delivery notes;
  - the **five integrity meters** (0–5) with their moments.

  There are **no ratings and no credit**: the prompt forbids them, which keeps AI rating help off (Q-SCOPE-2).
- **Where it shows:** the assessors' **Interview** tab, under the recording. Each time plays the recording from that moment.
- **Switch:** **Admin → AI settings → "AI review for the assessors"**, **on** by default.
- **Large recordings:** over 60 MB, the review uses the transcript and activity only, and says so. The same happens if the service refuses the video. OpenRouter documents no size limit.
- **First run (Alex M., a 3-minute interview):** it took 18 s and cost about $0.05, and it watched the video. It found "None seen" and noted for each outcome what was covered, with times.
- **The player:** the recording's parts are joined into **one continuous video**. Its length is worked out first, so the timeline works, and it has **back and forward 10 s** buttons and **speeds from 0.75× to 2×**.
- **Code:** database `20261217170000_interview_review.sql` (tested in `015`); server `web/src/lib/interview/review.ts`, `api/interview/review`; screen `components/flow/interview-review.tsx`, `interview-recording.tsx`; meters shared with the lab in `integrity-meters.tsx`.

## 7. Built (2026-12-17)

**Database** (each with a pgTAP test per role):
- `supabase/migrations/20261217100000_question_board.sql`: question places, the "to discuss" flag, `prep_boards`, `prep_comments`, the two-key lock (a trigger undoes a lock when the questions change), meetings, settling and reopening, and deadlines (`workflow_settings.deadlines`, the "settle" step). Test `012_question_board.test.sql` (39 checks).
- `20261217105000_interview_mode_ai.sql`, `20261217110000_ai_interview.sql`, `20261217120000_interview_script.sql`: the `ai` interview mode, `interview_attempts`, the private `interviews` bucket, set-up, reopening, the ID check result (server token only), explaining, the call and saving. Test `013_ai_interview.test.sql` (34 checks).
- `20261217130000_interview_recordings_admin.sql`: Admin → Testing clears a demo case's recordings when it erases or reloads the case.

**App:**
- Board: `web/src/components/flow/views/board.tsx` (assessors on Compare and prepare; the office on the case's Questions tab). Deadlines: Admin → Workflow.
- Advisor set-up and the assessors' review: `web/src/components/flow/views/interview.tsx`.
- Student: `web/src/components/flow/student-interview.tsx` on the student's Interview page.
- Server: `web/src/lib/interview/` (the ID check prompt, the interview plan, the server token) and `web/src/app/api/interview/` (id-check, token, save).
- The shared call: `web/src/components/flow/live-call.tsx`, used by the lab and the student interview.

**The server's token.** The ID check result and the locked script need a token only the web server holds (claim `plar_server = 'interview'`), made on the server with `server/plar-api.sh interview-key`. A student can't record a pass or read the questions ahead.

**Tested** (`harness`: `npm run ai-interview`):
- The failure path, with the real AI on Chrome's fake camera. The check failed with clear reasons ("We need your physical ID card…"). The student explained, the advisor saw the note and the result (no other card details), reopened it, and the student could start again.
- With `-- --pass` (a development server with the ID check skipped): a 75-second call. The AI interviewer opened ("This is your Discussion of Learning… about thirty minutes") and followed up on the spoken answer. The recording uploaded in 2 parts. The assessor loaded the recording and the transcript.
- The interview lab still passes after moving the call into the shared file.

**Added later on 2026-12-17:**
- The admin switches for the identity checks (§6a).
- Reconnecting after a drop (§6b).
- The AI review with the integrity meters, and the seamless player (§6c).
- **Snapshots keep locks:** Admin → Testing's restore put the questions back, which the board's trigger took as a change and undid any lock. The restore now marks itself (`20261217180000_restore_keeps_locks.sql`).
- **"Saved" shown** beside the credit recommendation.

**Tested by hand (project lead, Alex M., PLAR-2026-102)**, the whole flow:
- the question board, and the AI interview (3 minutes, ID 95%, not enforced);
- the AI review;
- final ratings, the report, logging, review and decision.

The case was then reloaded to "question board, before Jordan locks".

**Not built yet:**
- Email notices: tasks only, since email is waiting on DNS.
- An availability poll for the meeting: one assessor proposes a time and the other changes it.
- Recordings aren't copied into Admin → Testing snapshots.

## 8. Open questions for the department

- Do assessors meet by Zoom, Teams or phone today, and is the meeting required, or can a case skip it when the board settles everything?
- Who settles a disagreement about questions? The Manager or Director is our assumption.
- Is an AI-conducted interview wanted (Q-INT-1)? Is automated identity checking without a person acceptable (Q-INT-6)? This includes the 30% threshold and keeping only the fields above.
- Are AI integrity meters and "moments to watch" acceptable to assessors, as notes for a person to check (Q-INT-9)?
- How long are interview recordings kept, and who may watch them (Q-INT-2)?
