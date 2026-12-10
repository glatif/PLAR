# Testing PLAR by hand

A complete manual test: Alex Morgan's case from the first request to credit on the transcript, as every role, plus spot checks on the other 51 cases, access checks, admin settings and the phone layout. Everything is synthetic.

## Before you start

- **Address:** http://localhost:3100 (dev server) or https://plar.airl.ca (live). **Both use the same database**, so what you change shows on both.
- **Password for every account:** `demo1234`. On `/sign-in`, click a name under **Demo accounts**, or use **Sign in with Microsoft** and pick one.
- **Several roles at once:** a browser shares one sign-in across its windows, and incognito windows share one between them. Use a normal window, an incognito window and a second browser (Safari, Firefox), or sign out and back in. The role you're signed in as is shown at the top right.
- **AI is real:** each AI button costs about 1 to 5 US cents and takes 10 to 40 seconds. About $9 is left this month.
- **Files to upload:** sign in as Ghazanfar Latif (the admin) and open **Testing**: every case-study file downloads from there, one by one or as one zip (one file for each portfolio part: cover letter, resume, two Demonstration of Learning files, two evidence files and a reference letter; plus the university's course outlines, Program Plan and Degree Works audit). They're also in `case-study/files/`.
- **Start Alex again:** Admin → **Testing** → **Start again from the beginning**. It puts Alex's case back as it starts, at any stage, files included. **Save snapshot** first if you want to come back to where you are.
- **Undo everything:** `server/plar-api.sh seed` from the project folder (about 30 seconds). It resets all demo data. People an admin added, and snapshots an admin saved, stay.

| Account | Email | Role |
|---|---|---|
| Alex Morgan | student@demo.test | Student (the case study) |
| Sam Patel | advisor@demo.test | Advisor (Alex's advisor) |
| Maria Laurent | advisor2@demo.test | Another advisor |
| Jordan Rivera | assessor@demo.test | Assessor |
| Kai Thompson | writer@demo.test | Assessor |
| Lee Chen | manager@demo.test | PLAR Manager |
| Pat Okafor | director@demo.test | PLAR Director |
| Ghazanfar Latif | glatif@tru.ca | Admin |

Alex's case is **PLAR-2026-101**: credit for COMP 2681 (lower level) and COMP 3541 (upper level). It starts at the credit-room check.

---

## Part A. Alex's case, start to finish

Tick each line as you go. "Check" lines are what should happen; if one doesn't, note the step and what you saw.

### 1. Credit room · Sam Patel (advisor)
1. Sign in as **Sam Patel**. The bell at the top shows how many tasks are waiting.
2. Overview → **Needs your attention** → *Alex Morgan · Check credit room* (or **Caseload** → Alex Morgan).
   - Check: the case opens on **Overview** with "Waiting on you: Check the program has room…" and a tangerine dot on the **Credit room** tab.
3. Open **Credit room**. Read the two course panels (outcomes, recommended courses, link to TRU's page) and the **Program Plan** (the two requested courses are highlighted).
   - Check: "Counted from the Program Plan: 3 lower-level and 3 upper-level credits".
4. Click **Check with AI** in the purple panel.
   - Check: it finds that **COMP 2231 is still in progress** (recommended before COMP 3541) and names remaining courses that **overlap** (such as COMP 3611 or COMP 3261).
   - Check: **See exactly what was sent** shows `[STUDENT]`, `[EMAIL]` and so on, never Alex's name, email, phone or student number.
5. Click **Use this draft**. Check: the note fills in. Edit it if you like.
6. Click **There is room**. Check: "Room for 3 lower-level and 3 upper-level credits" is recorded, and the stage moves to **Readiness**.
   - Optional: on another case, try **No room** with an empty note. Check: it asks you to say why.

### 2. Questionnaire and resume · Alex Morgan (student)
1. Sign in as **Alex Morgan** (another window). Check: Overview shows the next step, and the stage track shows Readiness.
2. **Getting ready** → **Resume** → **Upload your resume** → `Resume.docx`.
   - Check: "Uploaded." and **Open your resume** appear. Open it: the text was read from the Word file, and the file can be downloaded.
3. Answer a few questions by hand. Check: "Saving… / Saved" under the list; reload the page and your answers are still there.
4. Click **Fill with the case study** (only Alex has this button). Check: "48 of 48 answered".
5. **Send to your advisor.** Check: the button is greyed out until every question is answered and there's a resume.

### 3. Recommendation · Sam Patel
1. Case → **Readiness** tab. Check: the answers by competency (Lower x/3, Upper x/3) and the resume are shown.
2. **Suggest with AI.** Check: it notices the **June to September 2021 gap** in the resume and suggests a recommendation with a draft note.
3. **Use this draft**, choose **Go ahead**, edit the note if you like, then **Send recommendation**.

### 4. Choice, fee and statement · Alex and Sam
1. Alex → **Getting ready**. Check: the advisor's note is shown. Click **Go ahead**.
2. Type a wrong name under the Statement of Authenticity and sign. Check: it refuses. Type **Alex Morgan** and **Sign the statement**.
3. Sam → case **Overview** → **Onboarding**: tick **fee received** and **registered**, then **Save**.
   - Check: the stage moves to **Portfolio**, and Alex now has a due date 24 weeks away.

### 5. Portfolio · Alex
1. **My portfolio.** Check: five parts, in order (cover letter, resume, Demonstration of Learning, evidence, reference letters), each with a few lines on what to include, and the resume already there.
2. Drag each file onto its part (or click the part to choose): **Cover letter** → `Cover-letter.pdf`; **Demonstration of Learning** → both `Demonstration-of-Learning-…pdf` files at once; **Evidence** → `Evidence-1-to-9.pdf` and `Evidence-10-to-18.pdf`; **Reference letters** → `Reference-letter-Mapleframe-Labs.pdf`. Check: "5 of 5 parts added".
3. Try a Word file on any part but the resume. Check: it's refused ("isn't a PDF file").
4. On one file, press **View** (it opens in the page), then **Replace** with the same file, then the bin icon to delete it, and drop it back. Check: one click each, no extra pages.
5. Optional: **Need more time?** Ask for 4 weeks with a reason. Sam sees **Extension request** on the case Overview and can approve it; the due date moves.
6. **Send for feedback** (write a note to the advisor if you like). Check: every part shows **Locked**.

### 6. First feedback round · Sam (with AI)
1. Case → **Feedback**. Check: "First round: detailed" and Alex's note.
2. **First pass with AI**, then **Add to the round**.
   - Check: suggestions appear in purple under "AI suggestions to decide on". They should mention outcome **3541-2** (too short, no evidence), the **missing student number**, the **resume gap** and **Evidence 10** (no reason given).
3. Before you release anything, check as Alex: **Feedback** shows nothing yet.
4. **Keep** some, **edit** one and **Keep**, **Dismiss** one, **Delete** one. (**Keep all** at the top keeps every suggestion still waiting.)
5. Add your own: **Add a comment**, choose a part, paste an exact sentence into **Passage**, write a comment, and try **From the comment library**.
6. **Portfolio** tab: check the passages are highlighted, and the comment count shows beside each part.
7. Write or edit the summary → **Release feedback**. If any suggestion is still waiting, a warning says the student won't see it, and the release asks you to confirm. Suggestions you haven't kept are dropped when you release.
8. Alex → **Feedback**. Check: only the comments you kept, plus your summary. **Mark as done** on one, then **undo**. Open a part from a comment: the passage is highlighted.

### 7. Second round and final submission
1. Alex → **My portfolio** (parts are unlocked) → **Send for feedback**. Check: it's now "the shorter round".
2. Sam → **Feedback** → AI or your own comments → **Release feedback**.
3. Alex → **Submit final portfolio**. Check: "Your final portfolio is submitted." Send for feedback is no longer offered.

### 8. Final checklist · Sam (with AI)
1. Case → **Checklist** → **Check with AI**. Check: it marks the cover letter (no student number), the resume (gap) and Evidence 10 as issues, and the reference letter as unclear.
2. Set each item to **OK** or **Issue** (with a note). They save on their own.
3. **Send for approval** (greyed out until all 9 are set). You could also send it back for changes from the Feedback tab.

### 9. Approval and assessors · Lee Chen (manager, with AI)
1. Sign in as **Lee Chen** → **Approvals**: Alex Morgan is under "To approve".
2. Open it → **Approval** tab → **Brief me with AI**. Check: it flags what matters (3541-2 thin), and lists assessor fit **by real name**, each once.
3. Try **Return to the advisor** with no note. Check: it asks for one. Then **Approve**.
4. Choose **Jordan Rivera** as chair and **Kai Thompson** as writer → **Assign assessors**. Check: choosing the same person twice is refused.
5. Optional: sign in as **Pat Okafor** and open the same case. Check: approving "belongs to another role" (it's set to the manager in Admin → Workflow).

### 10. Private ratings · Jordan Rivera, then Kai Thompson (assessors)
1. Jordan → **Assignments** → Alex → **Worksheet** → **Map evidence with AI**. Check: it shows where each outcome is addressed, marks **3541-2** and **3541-6** as only partly addressed, and gives **no ratings**.
2. Rate each outcome **I**, **S** or **O** with a short note. They save on their own; reload to check.
3. **Submit my ratings.** Check: they lock.
4. Before Kai submits:
   - Kai → **Compare and prepare**. Check: "Opens when you've both submitted". Kai can't see Jordan's ratings.
   - Lee (manager) → case → **Ratings**. Check: "Still private".
5. Kai → **Worksheet** → rate everything → submit.
6. Either assessor → **Compare and prepare**. Check: both sets side by side, with **Differ** where you disagree.
7. **Suggest questions with AI** → **Add** two → **Choose** them. Add one of your own.
8. **I'm ready**, as both Jordan and Kai.

### 11. Interview · Sam, then the assessors
1. Sam → **Interview bookings** shows Alex under "To book". Open it → pick a **future** date and time → **Book interview**.
2. Alex → **Interview**. Check: the same time, in Pacific time.
3. Jordan → **Interview**. Check: **Interview completed** is greyed out until identity is confirmed.
4. Sam → **Interview** → **Identity confirmed**. (The **Identity checks** link opens the separate ID-check lab.)
5. Jordan → type notes under each outcome (they save) → **Interview completed**.

### 12. Final ratings, credit and report · the assessors (with AI)
1. Kai (writer) → **Final ratings**: before-and-after table → set each final rating (with a reason if it changed).
2. **Recommended credit**: tick the courses, set the credits (they can't exceed the room), write the reasons → **Save recommendation**.
3. **Report** tab → **Draft with AI** → **Use this draft**. Check: the sections fill in, and the story agrees with the ratings.
4. Edit → **Send to the chair**.
5. Jordan (chair) → **Report**. Try **Ask for changes** with a note: it goes back to Kai, who revises and sends again. Then **Submit the report**.

### 13. Log, review, decide, release, credit
1. Sam → **Report and credit**. Check: the report is visible, but the recommended credit isn't. **Log the report.**
2. Lee → **Reports to review** → Alex → **Report** tab → **Check with AI**. Check: it reads whether the story, ratings and credit agree. **Endorse.**
3. Pat Okafor (director) → **Credit decisions** → Alex → **Decision** → **Brief me with AI**. Change the credit if you like (say why) → **Record the decision**.
4. Alex → **Result**. Check: "Not released yet."
5. Pat → **Release the result.**
6. Alex → **Result**. Check: credit, report and ratings table. **Appeal this result** sends an appeal that Pat sees under **Concerns and appeals**.
7. Sam → **Report and credit**: the Records request is written for you → **I've sent this to Records** → **Records has entered the credit**. Check: the case is **Closed** and Alex's result says it's on the transcript.

---

## Part B. Spot checks on the other cases

Each role has cases already at every stage. Open them from **Caseload**, **All cases** or **Assignments**.

| Try this | Sign in as | Case |
|---|---|---|
| Take a case nobody has | Sam or Maria | PLAR-2026-002, Caseload → **Take this case** |
| Approve an extension | Maria | PLAR-2026-012, Overview |
| A detailed feedback round | Sam | PLAR-2026-018 |
| A final check with the checklist | Sam | PLAR-2026-020 |
| A course-based case in feedback | (Devon Price's; view as Lee) | PLAR-2026-021 |
| Approve, then assign | Lee | PLAR-2026-022 / 023 (to approve), 024 (approved) |
| One assessor submitted, one not | Jordan or Kai | PLAR-2026-025 (Jordan still to rate) |
| An integrity concern | Pat | PLAR-2026-026, **Concerns and appeals** |
| An interview to confirm and complete | Sam, then Jordan | PLAR-2026-029 |
| The chair reviewing a draft | Jordan | PLAR-2026-033 |
| A disagreement in review | Pat | PLAR-2026-032 |
| Log a report | Sam | PLAR-2026-035 |
| Review a logged report | Lee | PLAR-2026-036 |
| **A report that doesn't match its award** (planted) | Lee or Pat | PLAR-2026-039, **Report** → Check with AI |
| Release a decided result | Pat or Lee | PLAR-2026-040 |
| Ask Records for credit | Sam | PLAR-2026-041 |
| An appeal after release | Pat | PLAR-2026-050 |

Also look at:
- **Manager or Director:** **Insights** (charts; hover a bar, **Show as a table**), **Team workload**, **All cases** (search, stage filters, "Needs a look", sorting).
- **Advisor:** **Comment library**, **Interview bookings**, **Messages** on a case (Alex sees them under **Messages**), and **Add a student** at the bottom of Caseload (it shows a temporary password once).
- **Every role:** **Raise a concern** on a case Overview goes to the Director.

## Part C. Who can't see what

Sign in as the person in the first column and paste the address.

| As | Open | Should |
|---|---|---|
| Maria Laurent | `/workspace/advisor/cases/PLAR-2026-101` | Not found (not her student) |
| Jordan, before he's assigned | `/workspace/assessor/cases/PLAR-2026-101` | Not found |
| Ghazanfar Latif (admin) | `/workspace/admin/cases`, then `/workspace/admin/cases/PLAR-2026-101` | A status list only; the case itself is not found |
| Alex | `/workspace/manager` | Sent back to the student workspace |
| Alex, mid-feedback | **Feedback** | No comments until they're released |
| Sam, before release | Case → **Report and credit** | Report yes, award no |
| Signed out | any `/workspace/...` address | Sent to sign-in |
| Another advisor | a portfolio file link copied from Alex's case | Not found |

## Part D. Admin · Ghazanfar Latif

1. **People:** add a person (an `@example.test` email), give roles, promote, reset the password, deactivate (they can't sign in), reactivate, then delete them. Every change shows in the activity list.
2. **Roles & access:** what each role does and sees.
3. **Case status:** every case's stage, without content.
4. **AI settings:**
   - Search for another model (try "claude" or "gpt"), select it and save. Run any AI button and check the model's name under the answer. **Switch back to Gemini 4 Hydrogen** afterwards.
   - Turn one feature off and save. Check: that button says "Switched off by an admin".
   - Turn on **Rating second look** (not confirmed by the department). Check: after an assessor submits, a **Compare with AI** panel appears on their worksheet. **Turn it off again.**
   - Turn off **AI buttons** to switch everything off.
5. **AI activity:** every run, with person, case, model, tokens and cost, but no content.
6. **Workflow:** move "Approve portfolios" to the Director, save, and check the Director's Approvals page can now approve. **Move it back to the Manager.**
7. **Testing:**
   - Download a file, and the zip of all of them.
   - **Save snapshot** of Alex's case, with a name. It shows under **Saved snapshots** with its stage, record count and files.
   - **Erase Alex's case**. Check: as Alex, there's no case (the page asks what you'd like credit for); as Sam, it's gone from the caseload.
   - **Load** the snapshot. Check: as Alex and as Sam, the case is back where it was, and its uploaded files open.
   - **Start again from the beginning** puts the case as it starts in the demo data.
   - Any other demo case: **Save**, then **Erase**, then **Load** it back. Real students' cases (not demo.test accounts) can't be touched here.
8. **Microsoft sign-in**, and **Test identity check** / **Identity checks** (the ID lab; the password to see the photos is `demo1234`).

## Part E. Phone and small screens

Open http://localhost:3100 in your browser's phone view (Chrome: right-click → Inspect → the phone icon), or open the live site on your phone. For each role, check: the menu becomes a row of tabs at the top, nothing scrolls sideways, tables scroll inside their own box, and buttons are easy to tap. Also check the new favicon in the browser tab, and add the site to your phone's home screen to see the icon.

## Part F. When you've finished

- Put Alex back: Admin → Testing → **Start again from the beginning** (or **Load** a snapshot you saved).
- Reset all the demo data: `server/plar-api.sh seed`
- To report a problem, note the **account**, the **case number**, the **tab**, what you clicked, and what you expected. A screenshot helps.
