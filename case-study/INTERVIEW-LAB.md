# Using the interview lab

A practice interview of 2 to 30 minutes with a live AI voice, full screen and on camera, based on a resume, followed by critical feedback from an AI grader who watches the recording. Every interview is saved under **Past interviews** until you delete it. It's a test for the team, not part of any case. **Use synthetic resumes only**, such as Alex Morgan's.

## Before you use the lab

- **Who:** admins only. Sign in as **Ghazanfar Latif**, the admin (glatif@tru.ca, password `demo1234`) and open **Interview lab** in the sidebar.
- **Where:** https://plar.airl.ca or http://localhost:3100. Chrome or Edge on a computer works best. Safari works; Firefox may record the interviewer's voice only.
- **You need:** a camera and a microphone, and **headphones** if you can (without them, the interviewer can hear itself through your speakers). Your browser asks to use the camera and microphone the first time. Without a camera, the call runs audio only.
- **A resume:** a Word (.docx), PDF or text file with selectable text, up to 20 MB, or the **Use Alex Morgan's resume** button. Alex's resume, and the rest of the case-study files, can also be downloaded from Admin → **Testing**.
- **What goes where:**
  - The resume is sent to Google's Gemini with names, emails, phone numbers and addresses taken out first.
  - The call's sound goes to Gemini as you speak, unmasked.
  - When the call ends, it's **saved in PLAR's own database**: the plan, the transcript, the feedback and the recording (in a private storage area). Only admins can see it, and **Delete completely** removes all of it.
  - For grading, the recording is uploaded to Gemini and deleted there straight after.
- **Cost** (roughly, in US dollars, with grading):

  | Length | About |
  |---|---|
  | 2 minutes | 6 to 8 cents |
  | 5 minutes | 15 cents |
  | 10 minutes | 30 cents |
  | 30 minutes | under $1 |

## 1. Read the resume

1. Click **Choose a resume** and pick the file, or click **Use Alex Morgan's resume**.
2. Optional: type the person's name under **Their name, to take out**. If you leave it empty, the first line of the resume is taken as the name.
3. Click **Read the resume**. It takes about 5 to 10 seconds.

**What you should see:** **What the interviewer will ask about**, with a two-sentence summary and three to five questions, each tied to something specific in the resume and with a follow-up. **See exactly what was sent** shows the resume text as Gemini received it, with the name and contact details replaced by tokens such as [STUDENT] and [EMAIL].

## 2. The interview

1. Choose a **Voice** (Sulafat, warm, is the default) and a **Length**: 2, 5, 10 or 30 minutes.
2. Click **Start the interview**. The screen goes **full screen**, and a briefing opens:
   - it says this is an **AI-based interview**, and how it works: you'll hear each question and see it on screen, answer out loud with real examples, take your time, how long it lasts, that it's recorded, and to keep notes and other screens away;
   - your camera preview, and a microphone check ("Microphone hears you" when you speak).
3. Click **I'm ready, begin**, or **Not now** to go back.
4. The interview:
   - **you fill the screen**, and the **AI interviewer** is a small window at the top right, outlined in orange while it speaks;
   - **The interviewer asks** shows the current question as a caption at the bottom;
   - the top left shows the red **Recording** light and the time left;
   - **End interview** ends it early. If you leave full screen (Esc), a **Full screen** button brings it back.

**What you should see and hear:**
- The interviewer greets you within a few seconds, says how long you'll talk, and asks the first question.
- One short question at a time, and follow-ups built on what you just said: a specific moment, what you did yourself, what you learned, where you've used it since.
- Neutral thanks only. It shouldn't praise or judge your answers ("great answer"), lead you, or answer for you.
- In 10- and 30-minute interviews, it checks the time about halfway.
- Near the end (20 seconds before, or a minute in longer interviews), it starts wrapping up. At the end, your microphone stops and it says goodbye, then the interview closes by itself. It's cut off 30 seconds after the end in any case.
- Google ends a live connection after about ten minutes. In longer interviews, the call carries on by itself on a new connection, and the conversation continues where it was.

## 3. After the call

The screen leaves full screen. The **Finished** panel shows how long you talked, plays back the recording, and says **Saved to Past interviews**.

- **Grade the interview:** the grader reads the resume, the planned questions and the transcript (with times), and watches the recording. It takes about 10 to 40 seconds. The button only works once the student has said something.
- **Transcript:** downloads the conversation as text, each line with its time and marked **Interviewer** or **Student**. After grading, it becomes **Transcript and feedback**, with the feedback added at the end.
- **Video:** downloads the recording (a .webm file; open it in Chrome or VLC).
- **Talk again:** a new interview with the same questions (saved separately). **Another resume:** start over.

## Past interviews

The **Past interviews** tab lists every saved interview, newest first: the resume, when, how long, who ran it, the grade, and an integrity flag if there was one. Click one to open it:

- the recording, to play;
- **Grade the interview** if it wasn't graded yet;
- **Transcript** (or **Transcript and feedback**) and **Video** downloads;
- the feedback, and under **The plan and the transcript**, the summary, the planned questions and the whole conversation with times;
- **Delete completely**: after you confirm, the recording (video and sound), the transcript, the questions and the feedback are all removed. It can't be undone.

## 4. Reading the feedback

The feedback is meant to be **critical and short**, and written about **the student** ("The student described…"). It's practice feedback, not a PLAR assessment.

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
| "Not saved" after the interview | Click **Save again**. The recording is still in the browser until you leave the page. |
| "The connection dropped and couldn't be resumed" | The interview ends and is saved as far as it got. Start a new one. |
| "The Gemini key has run out of quota" or "was refused" | The key's limits or billing in Google AI Studio need checking. |
| "There's no Gemini key on this server yet" | The key isn't set on that server. It goes in `web/.env.local` as `GEMINI_API_KEY`, and is sent at deploy. |
| No recording after the call | The browser couldn't record (some Firefox versions). Grading still works from the transcript. |
| Captions show odd words | Captions are automatic. The grader is told to allow for that, and checks the recording. |

## 7. Automated check

From the project's `harness` folder, `npm run interview-lab` runs the whole thing in Chrome. It plays a spoken answer as a fake microphone and uses Chrome's test camera (a green animated pattern, which the grader will mention). It checks:

- the plan;
- the briefing;
- the full-screen call;
- a dropped connection resuming (on a development server);
- saving;
- grading;
- the download;
- Past interviews, and deleting.

By default it runs a 5-minute interview but ends after the first answer (about 5 cents). With `-- --full`, it lets a 2-minute interview run out. Run it only when the lab changes.
