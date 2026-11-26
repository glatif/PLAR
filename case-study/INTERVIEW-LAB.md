# Using the interview lab

A two-minute practice interview with a live AI voice, on camera, based on a resume, followed by critical feedback from an AI grader who watches the recording. It's a test for the team, not part of any case. **Use synthetic resumes only**, such as Alex Morgan's.

## Before you use the lab

- **Who:** admins only. Sign in as **Robin Admin** (password `demo1234`) and open **Interview lab** in the sidebar.
- **Where:** https://plar.airl.ca or http://localhost:3100. Chrome or Edge on a computer works best. Safari works; Firefox may record the interviewer's voice only.
- **You need:** a camera and a microphone, and **headphones** if you can (without them, the interviewer can hear itself through your speakers). Your browser asks to use the camera and microphone the first time. Without a camera, the call runs audio only.
- **A resume:** a Word (.docx), PDF or text file with selectable text, up to 20 MB, or the **Use Alex Morgan's resume** button. Alex's resume, and the rest of the case-study files, can also be downloaded from Admin → **Testing**.
- **What goes where:**
  - The resume is sent to Google's Gemini with names, emails, phone numbers and addresses taken out first.
  - The call's sound goes to Gemini as you speak, unmasked.
  - The recording stays in your browser until you press **Grade the interview**. Then it's uploaded to Gemini for grading and deleted straight after.
  - PLAR saves nothing.
- **Cost:** about 6 to 8 US cents for a full try with grading (about 1 cent to read the resume, 3 cents for the call, 2 to 4 cents to grade).

## 1. Read the resume

1. Click **Choose a resume** and pick the file, or click **Use Alex Morgan's resume**.
2. Optional: type the person's name under **Their name, to take out**. If you leave it empty, the first line of the resume is taken as the name.
3. Click **Read the resume**. It takes about 5 to 10 seconds.

**What you should see:** **What the interviewer will ask about**, with a two-sentence summary and three to five questions, each tied to something specific in the resume and with a follow-up. **See exactly what was sent** shows the resume text as Gemini received it, with the name and contact details replaced by tokens such as [STUDENT] and [EMAIL].

## 2. The call

1. Choose a **Voice** (Sulafat, warm, is the default).
2. Click **Start the two minutes**. Allow the camera and microphone if asked.
3. The screen turns into a call:
   - the interviewer's tile on the left, and your camera on the right;
   - the tile of whoever is speaking is outlined in orange;
   - **The interviewer asks** shows the current question in large text;
   - the top bar shows the red **Recording** light and the time left.
4. The interviewer greets you within a few seconds and asks the first question. Answer out loud, as you would in a real Discussion of Learning. You can talk over it to interrupt.

**What you should see and hear:**
- One short question at a time, and follow-ups built on what you just said: a specific moment, what you did yourself, what you learned, where you've used it since.
- Neutral thanks only. It shouldn't praise or judge your answers ("great answer"), lead you, or answer for you.
- At about 20 seconds left, it starts wrapping up. At 2:00 your microphone stops and it says goodbye. The call ends by itself, and is cut off at 2½ minutes in any case.
- **End now** ends the call early.

## 3. After the call

The **Finished** panel shows how long you talked and plays back the recording.

- **Grade the interview:** the grader reads the resume, the planned questions and the transcript (with times), and watches the recording. It takes about 10 to 40 seconds. The button only works once the student has said something.
- **Transcript:** downloads the conversation as text, each line with its time and marked **Interviewer** or **Student**. After grading, it becomes **Transcript and feedback**, with the feedback added at the end.
- **Video:** downloads the recording (a .webm file; open it in Chrome or VLC).
- **Talk again:** a new call with the same questions. **Another resume:** start over.

## 4. Reading the feedback

The feedback is meant to be **critical and short**. It's practice feedback, not a PLAR assessment.

- **Grade:** Strong, Adequate, Thin, or Too short to judge, with the main reason in one or two sentences.
- **By question:** each planned question rated Strong, Adequate, Thin or Not reached, with one line on what was missing or what worked.
- **Strengths, Gaps, Next time:** up to three points each.
- **Delivery** (not part of the grade): how confident you came across (Confident, Mostly confident, Hesitant, or Can't tell) and what could be seen: pace, pauses, clarity, posture, looking at the camera or away, with times.
- **Integrity** (for a person to check, never a finding): None seen, Worth a look, or Strong signs, with the time of each sign: a pause of more than about 8 seconds before answering, eyes moving as if reading, a read-aloud rhythm, typing, another voice or whispering, or looking off-screen as if at notes.

Keep in mind: people from oral and Indigenous traditions, and people speaking a second language, may pause longer or look away out of respect. The grader is told this, and told not to comment on appearance, accent, setting or disability, but **treat Delivery and Integrity as prompts for a person, not conclusions.** The department hasn't yet decided whether AI should judge delivery or integrity.

## 5. Things to try

- **A strong answer:** tell one story with a specific situation, what you did yourself, the result, what you learned and where you've used it since. The question should rate Strong or Adequate.
- **A thin answer:** answer in general terms ("I'm good at teamwork"). It should rate Thin and say what's missing.
- **No answer:** stay silent after a question. The interviewer should wait or offer to repeat the question, not answer for you.
- **A long pause:** wait 10 seconds before answering one question. Integrity should show **Worth a look** with that time.
- **Reading:** read an answer from a note beside the screen. Integrity should point to it.
- **Another language:** answer in French or Punjabi. The interviewer should reply in that language.
- **Your own made-up resume:** a short Word file is enough. The questions should come from what's in it.

## 6. If something goes wrong

| What you see | What to do |
|---|---|
| "The camera or microphone is blocked" | Click the camera icon or the padlock in the address bar, allow both for the site, and try again. |
| The interviewer hears itself or keeps interrupting | Use headphones, or turn the speaker volume down. |
| "That plan has expired" | Plans last an hour. Click **Another resume** and read it again. |
| "The Gemini key has run out of quota" or "was refused" | The key's limits or billing in Google AI Studio need checking. |
| "There's no Gemini key on this server yet" | The key isn't set on that server. It goes in `web/.env.local` as `GEMINI_API_KEY`, and is sent at deploy. |
| No recording after the call | The browser couldn't record (some Firefox versions). Grading still works from the transcript. |
| Captions show odd words | Captions are automatic. The grader is told to allow for that, and checks the recording. |

## 7. Automated check

From the project's `harness` folder, `npm run interview-lab` runs the whole thing in Chrome. It plays a spoken answer as a fake microphone and uses Chrome's test camera (a green animated pattern, which the grader will mention). It checks the plan, the call, the recording, the grading and the download. By default it ends after the first answer (about 4 cents). With `-- --full`, it lets the two minutes run out. Run it only when the lab changes.
