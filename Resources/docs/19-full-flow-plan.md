# The full PLAR flow: build plan (2026-11-24)

Project lead's request (2026-11-24): build the whole journey, role by role, with AI help for staff, a worked case study, and enough synthetic data that the app looks two to three months old. This page is the plan we build against. Facts from the department's materials carry a source ID; everything else is a **proposal**.

[← Back to index](index.md)

## 1. Two pathways

| Pathway | What it is | Judged against | Status |
|---|---|---|---|
| **Competency-based** | Elective (unassigned) credit, lower and upper level | The 8 Critical Competencies, I/S/O [P1-B p.31–36; P1-G] | Documented; the stakeholders' Project #1 [EMAIL] |
| **Course-based** | Credit for named courses | Each course's published learning outcomes | TRU offers it ([TRU-WEB]). **Not** in the stakeholders' materials: proposal, to confirm with the department |

The case study is course-based: a self-taught web designer asking for **COMP 2681** and **COMP 3541**, both required in TRU's Bachelor of Computing Science [TRU-WEB]. Everything else (people, approvals, interview, report, decision) is the same for both pathways (**proposal**: TRU's public pages don't describe how course portfolios are assessed).

## 2. Stages

`intake → readiness → onboarding → portfolio ⇄ feedback → approval → assessment → interview → report → review → decision → credit → closed`

| Stage | Waiting on | Leaves when |
|---|---|---|
| intake | Advisor: is there credit room? | Room recorded (or closed as not eligible) |
| readiness | Student: questionnaire and resume. Then advisor: recommendation. Then student: go ahead? | Student chooses to go ahead |
| onboarding | Advisor: fee and registration. Student: authenticity statement | All three done; the 24-week due date is set [P2-I p.64] |
| portfolio | Student | Sends for feedback, or submits the final |
| feedback | Advisor (detailed, second, then final with the checklist) | Feedback released, or sent for approval |
| approval | Manager (adjustable): approve, then choose chair and writer | Two assessors assigned |
| assessment | Both assessors, **privately**; then the **question board**: they agree and both lock the questions (the Manager or Director can settle) | Both locked |
| interview | Advisor sets up the **AI interview** (or books a person); the student takes it from their portal after an AI ID check; AI review for the assessors; assessors watch and complete it | Interview completed |
| report | Assessors: consensus, then writer drafts, chair reviews | Report submitted |
| review | Advisor logs; Manager reviews | Endorsed (or returned) |
| decision | Director | Decided |
| credit | Office releases; advisor asks Records for credit entry | Credit recorded |

## 3. Who sees what

| Data | Student | Advisor | Assessor | Manager | Director | Admin |
|---|---|---|---|---|---|---|
| Cases | Own | Own caseload, plus unassigned | Assigned | All | All | Status only |
| Portfolio and files | Own | Caseload | Assigned | All | All | No |
| Questionnaire, plan, onboarding | Own | Caseload | Plan only | All | All | No |
| Feedback in progress | No (released only) | Caseload | No | All | All | No |
| Private ratings and notes | No | No | Own; partner's after both submit | After both submit | After both submit | No |
| Interview time | Own | Caseload | Assigned | All | All | No |
| Report and recommended award | No | After submission | Assigned | After submission | After submission | No |
| Final result | After release | After decision | After decision | Yes | Yes | No |
| Staff activity entries | No | Yes | Yes | Yes | Yes | No |
| Messages with advisor | Own | Caseload | No | No | No | No |
| Concerns and appeals | Own appeal | Raised by them | Raised by them | All | All | No |
| AI results | No | Their own features | Own | Decision features, plus advisors' | Same | Usage only, no content |
| AI settings, workflow settings, people | No | No | No | No | No | Yes |

## 4. AI, with a person deciding

Model: `google/gemini-4-hydrogen` through OpenRouter (project lead, 2026-11-24). The admin can switch to any other OpenRouter model and turn each feature on or off. Every call: names, emails, phone numbers, student numbers, addresses and links are masked first; `data_collection: "deny"`; the exact masked text is kept and can be viewed; nothing changes on the case until a person acts on it. **Synthetic data only** until the department approves AI use on real student work.

| # | Feature | For | Output |
|---|---|---|---|
| 1 | Credit-room check | Advisor | Room by level, course fit, missing or conflicting items |
| 2 | Readiness recommendation | Advisor | Strengths, gaps, suggested recommendation, draft note |
| 3 | Feedback first pass (detailed, second) | Advisor | Comments with exact quotes, gaps, draft summary |
| 4 | Final checklist | Advisor | Checklist findings |
| 5 | Approval brief | Manager, Director | Flags for the approval, assessor fit |
| 6 | Evidence map | Assessor | Where each criterion is addressed. No scores |
| 7 | Interview questions | Assessor | Questions for the gaps |
| 8 | Rating second look | Assessor | Suggested I/S/O. **Off by default**: AI scoring is unconfirmed [Q-SCOPE-2]. Only after the assessor submits their own ratings [P1-B p.22–23] |
| 9 | Report draft | Assessor (writer) | Draft sections in the department's tone |
| 10 | Report check | Manager, Director | Does the award match the story? |
| 11 | Decision brief | Director | One-page summary and flags |

The AI voice interview: the admin lab in [20-ai-interview.md](20-ai-interview.md); the question board and the student's AI interview in the case (built 2026-12-17) in [21-question-board-and-ai-interview.md](21-question-board-and-ai-interview.md).

## 5. Pages

| Role | Pages |
|---|---|
| Student | Overview, Readiness, My portfolio (and each section), Feedback, Interview, Messages, Result |
| Advisor | Overview, Caseload, Case workspace, Interview bookings, Comment library |
| Assessor | Overview, Assignments, Case workspace (portfolio, worksheet, prepare, interview, consensus, report) |
| Manager | Overview, Approvals, Assign assessors, Reports to review, All cases, Team workload, Insights |
| Director | Overview, Credit decisions, Concerns and appeals, All cases, Insights |
| Admin | Overview, People, Roles & access, Case status, AI settings, AI activity, Workflow settings, Microsoft sign-in, Identity checks |

## 6. Order of work

1. Temporary private copy of PLAR's Supabase for building; live stays untouched until the end.
2. Database: stages, tables, access rules, workflow actions, pgTAP tests per role.
3. Case study documents and curriculum.
4. AI layer and admin settings.
5. Pages, role by role.
6. Synthetic history: about 44 cases over 12 weeks.
7. Walk the case study through every step as every role; then live.

## 7. Built and checked (2026-11-24)

- Database: migrations `20261124100000` and `20261124100100`; 126 pgTAP tests; `harness` 25 checks.
- Every page of every role opens on desktop and phone with no errors (`npm run pages`).
- `npm run walk` takes Alex's case from credit room to credit recorded as all six roles, with the access checks. It passed with the **stand-in** for the AI (`npm run mock-ai`).
- **Real AI checked (2026-11-25):** the walk passed on the live site with `google/gemini-4-hydrogen` (8 min 23 s, $0.28). Reading the answers found five problems, now fixed and re-tested. Results, times and costs: [`case-study/results/2026-11-25-results.md`](../../case-study/results/2026-11-25-results.md).
- Masking can't catch names it isn't told about, such as a referee's in free text, so reference letters are never sent, only that one is on file. Real student work needs a stronger check and the department's approval first.
