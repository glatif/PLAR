// Walks Alex Morgan's case study through the real app, as every role, from the credit-room check to the credit
// being recorded, with real AI calls (synthetic data, masked). Needs freshly seeded demo data.
// Usage: npm run walk [-- --shots <folder>] [--from <part>] [--until <part>] [--mock-ai]        PLAR_APP_URL=… to test a deployed copy.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "playwright";
import { APP, as, launch, problems } from "./lib/browser.js";

// With --mock-ai the app is talking to the stand-in, so what the AI says isn't judged.
const mock = process.argv.includes("--mock-ai");
/** --from 9 carries on a walk that stopped at part 9. */
const from = process.argv.includes("--from") ? Number(process.argv[process.argv.indexOf("--from") + 1]) : 0;
/** --until 5 stops after part 5 (for example, to get the portfolio uploaded and then try Admin → Testing). */
const until = process.argv.includes("--until") ? Number(process.argv[process.argv.indexOf("--until") + 1]) : Infinity;
const REF = process.env.PLAR_CASE ?? "PLAR-2026-101";
const FILES = resolve(import.meta.dirname, "../../case-study/files/1-student");
const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await launch();
let n = 0, failed = 0;
const ok = (text: string, pass: boolean, detail = "") => { if (!pass) failed += 1; console.log(`  ${pass ? "✓" : "✗"} ${text}${detail ? `  (${detail})` : ""}`); };
const says = (text: string, pass: boolean, detail = "") => (mock ? console.log(`  –${text} (not judged: stand-in)`) : ok(text, pass, detail));
const times: [string, number][] = [];
let partStart = Date.now(), partName = "";
/** Starts a part and notes how long the last one took. */
const part = (t: string) => {
  if (partName) times.push([partName, (Date.now() - partStart) / 1000]);
  if (t && Number.parseInt(t) > until) return finish();
  partName = t; partStart = Date.now(); if (t) console.log(`\n${t}`);
};
const shot = async (p: Page, name: string) => { if (shots) await p.screenshot({ path: `${shots}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage: true }); };
const filmDir = process.argv.includes("--film") ? process.argv[process.argv.indexOf("--film") + 1] : null;
if (filmDir) mkdirSync(filmDir, { recursive: true });
/** --film: a viewport picture for the video, with the given part of the page near the top. */
async function film(p: Page, name: string, focus?: string | ReturnType<Page["locator"]>) {
  if (!filmDir) return;
  await p.evaluate(() => window.scrollTo(0, 0));
  if (focus) {
    const el = typeof focus === "string" ? p.locator("main").getByText(focus).filter({ visible: true }).first() : focus.first();
    await el.evaluate((e) => { const y = e.getBoundingClientRect().top + window.scrollY - 92; window.scrollTo(0, Math.max(0, y)); }).catch(() => {});
  }
  await p.mouse.move(1430, 890);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${filmDir}/${name}.png` });
}
const aiPanel = (p: Page, label: string) => p.locator(`section[aria-label="${label} (AI)"]`);
const ready = async (p: Page) => { await p.waitForSelector("h1"); await p.waitForFunction(() => !document.querySelector("main .animate-pulse")); await p.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {}); };
const open = async (p: Page, path: string) => { await p.goto(APP + path); await ready(p); };
const tab = (p: Page, role: string, t: string) => open(p, `/workspace/${role}/cases/${REF}?tab=${t}`);
const body = async (p: Page) => (await p.locator("main").innerText()).replace(/\s+/g, " ");
const button = (p: Page, name: string | RegExp) => p.locator("main").getByRole("button", { name, exact: typeof name === "string" }).first();
/** Clicks and waits for the server to answer: either the message, or the text we expect. */
async function press(p: Page, name: string | RegExp, expect?: string | RegExp) {
  await button(p, name).click();
  if (expect) await p.locator("main").getByText(expect).filter({ visible: true }).first().waitFor();
  else await p.waitForTimeout(2500);
  await p.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
}
/** Runs one AI feature and returns the panel's text. */
async function ai(p: Page, label: string) {
  const panel = p.locator(`section[aria-label="${label} (AI)"]`);
  const started = Date.now();
  await panel.getByRole("button", { name: /with AI|Run again/ }).click();
  await panel.getByText("A suggestion. You decide.").waitFor({ timeout: 130_000 }).catch(() => {});
  await p.waitForTimeout(800);
  const text = (await panel.innerText()).replace(/\s+/g, " ");
  const sent = await panel.locator("pre").textContent().catch(() => "");
  ok(`AI: ${label}`, text.includes("A suggestion. You decide."), `${Math.round((Date.now() - started) / 1000)} s${text.includes("You decide") ? "" : `: ${text.slice(0, 200)}`}`);
  ok("  nothing identifying was sent", !/Alex|Morgan|alex\.morgan|416-555|T00612345|Sample Lane/i.test(sent ?? ""), (sent ?? "").match(/Alex|Morgan|416-555|T00612345|Sample Lane/i)?.[0] ?? `${(sent ?? "").length} characters checked`);
  return { panel, text };
}
const autosaved = (p: Page) => p.waitForTimeout(2200);
const upload = async (p: Page, scope: ReturnType<Page["locator"]>, files: string | string[]) => { await scope.locator("input[type=file]").first().setInputFiles(files); await scope.getByText(/Uploaded\.|Replaced\.|files uploaded/).first().waitFor({ timeout: 60_000 }); await p.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {}); };
const section = (p: Page, title: string) => p.locator("main section").filter({ has: p.getByRole("heading", { name: title, exact: true }) });

const student = await as(browser, "student");
const advisor = await as(browser, "advisor");
const manager = await as(browser, "manager");
const director = await as(browser, "director");
const chair = await as(browser, "assessor");
const writer = await as(browser, "writer");
const admin = await as(browser, "admin");
const other = await as(browser, "advisor2");

if (from === 0) {
part("Before anything: who can't get in");
for (const [p, who, path] of [[other, "another advisor", `/workspace/advisor/cases/${REF}`], [chair, "an assessor not on the case", `/workspace/assessor/cases/${REF}`], [admin, "the admin", `/workspace/admin/cases/${REF}`]] as const) {
  await p.goto(APP + path); await p.waitForTimeout(2500);
  ok(`${who} can't open the case`, !(await p.locator("body").innerText()).includes("Alex Morgan"));
}
await student.goto(`${APP}/workspace/manager/cases`); await student.waitForTimeout(2000);
ok("the student can't open the manager's workspace", student.url().includes("/workspace/student"));

}
if (from <= 1) {
part("1. Credit room (advisor)");
await tab(advisor, "advisor", "plan");
await film(advisor, "advisor-plan-top");
const room = await ai(advisor, "Credit-room check");
says("  finds that COMP 2231 isn't finished", /COMP 2231/.test(room.text));
says("  finds overlapping courses still to take", /COMP 3261|COMP 3611|COMP 2921/.test(room.text));
await shot(advisor, "advisor-credit-room-ai");
await film(advisor, "credit-room-ai", aiPanel(advisor, "Credit-room check"));
await film(advisor, "credit-room-plan", "Program Plan");
await film(advisor, "credit-room-courses", "COMP 2681 · Web Site Design and Development");
await room.panel.getByRole("button", { name: "Use this draft" }).click(); await advisor.waitForTimeout(2500);
await film(advisor, "credit-room-form", "Is there room for PLAR credit?");
ok("  the draft fills the note", (await advisor.locator("textarea[name=note]").inputValue()).length > 20);
ok("  the room is counted from the plan: 3 and 3", (await advisor.locator("input[name=lower]").inputValue()) === "3" && (await advisor.locator("input[name=upper]").inputValue()) === "3");
await press(advisor, "There is room", "Room for");

}
if (from <= 2) {
part("2. Questionnaire and resume (student)");
await open(student, "/workspace/student/readiness");
await upload(student, section(student, "Resume"), `${FILES}/Resume.docx`);
ok("the Word resume was read", await student.getByRole("button", { name: "View your resume" }).waitFor().then(() => true, () => false));
await press(student, "Fill with the case study", /48 of 48 answered/);
await shot(student, "student-readiness");
await film(student, "student-readiness-top");
await film(student, "student-questionnaire", "Readiness questionnaire");
await press(student, "Send to your advisor", /^Sent/);

}
if (from <= 3) {
part("3. Recommendation (advisor)");
await tab(advisor, "advisor", "readiness");
const rec = await ai(advisor, "Readiness recommendation");
says("  notices the resume gap in 2021", /2021/.test(rec.text));
await shot(advisor, "advisor-recommendation-ai");
await film(advisor, "recommendation-ai", aiPanel(advisor, "Readiness recommendation"));
await rec.panel.getByRole("button", { name: "Use this draft" }).click(); await advisor.waitForTimeout(2500);
await advisor.getByText("Go ahead", { exact: true }).first().click();
await film(advisor, "recommendation-form", "Your recommendation");
await press(advisor, "Send recommendation", "Waiting for the student's choice.");

}
if (from <= 4) {
part("4. Choice, statement, fee (student and advisor)");
await open(student, "/workspace/student/readiness");
await press(student, "Go ahead", "Before your portfolio opens");
await student.fill("input[name=name]", "Alex Morgan");
await film(student, "student-statement", "Before your portfolio opens");
await press(student, "Sign the statement", /Signed .* as Alex Morgan/);
await open(advisor, `/workspace/advisor/cases/${REF}`);
await advisor.locator("input[name=fee]").check(); await advisor.locator("input[name=registered]").check();
await press(advisor, "Save", "Build the portfolio");

}
if (from <= 5) {
part("5. Portfolio (student)");
await open(student, "/workspace/student/portfolio");
// The portfolio's parts (since 2026-12-08), uploaded the way a student would: PDFs, two files in some parts.
await upload(student, section(student, "1. Cover letter"), `${FILES}/Cover-letter.pdf`);
await upload(student, section(student, "3. Demonstration of Learning"), [`${FILES}/Demonstration-of-Learning-COMP-2681.pdf`, `${FILES}/Demonstration-of-Learning-COMP-3541.pdf`]);
await upload(student, section(student, "4. Evidence"), [`${FILES}/Evidence-1-to-9.pdf`, `${FILES}/Evidence-10-to-18.pdf`]);
await upload(student, section(student, "5. Reference letters"), `${FILES}/Reference-letter-Mapleframe-Labs.pdf`);
ok("every part is added", /5 of 5 parts added/.test(await body(student)), (await body(student)).match(/\d of 5 parts added/)?.[0]);
await shot(student, "student-portfolio");
await film(student, "student-portfolio-top");
await film(student, "student-portfolio-outcomes", "3. Demonstration of Learning");
await film(student, "student-portfolio-evidence", "4. Evidence");
await open(student, "/workspace/student/portfolio");
await press(student, "Send for feedback", "Your advisor is reading it");
ok("locked while the advisor reads it", /Locked/.test(await body(student)));

}
if (from <= 6) {
part("6. First feedback round (advisor, with AI)");
await tab(advisor, "advisor", "feedback");
const fb = await ai(advisor, "Feedback first pass");
says("  notices outcome 3541-2", /3541-2|server and client|3541/.test(fb.text));
await film(advisor, "feedback-ai", aiPanel(advisor, "Feedback first pass"));
await fb.panel.getByRole("button", { name: "Add to the round" }).click();
await advisor.getByText(/AI suggestions to decide on/).waitFor(); await advisor.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
await film(advisor, "feedback-suggestions", "AI suggestions to decide on");
const suggestions = Number((await body(advisor)).match(/AI suggestions to decide on \((\d+)\)/)?.[1] ?? 0);
ok("  suggestions wait for a decision", suggestions >= 6, `${suggestions}`);
await open(student, "/workspace/student/feedback");
ok("  the student sees none of it yet", !/Comment|Keep doing this|Say more/.test(await body(student)));
for (let i = 0; i < 4; i += 1) { await button(advisor, "Keep").click(); await advisor.waitForTimeout(1800); }
for (let i = 0; i < 2; i += 1) { await button(advisor, "Dismiss").click(); await advisor.waitForTimeout(1800); }
await film(advisor, "feedback-decided", "Your comments");
await shot(advisor, "advisor-feedback-ai");
await film(advisor, "feedback-release", "Release the feedback");
await button(advisor, "Release feedback").click();
await advisor.waitForTimeout(4000);
await open(student, "/workspace/student/feedback");
const comments = await student.getByRole("button", { name: "Mark as done" }).count();
ok("the student sees only what was kept", comments >= 4 && comments < suggestions, `${comments} of ${suggestions}`);
await shot(student, "student-feedback");
await film(student, "student-feedback");
await student.locator("main a[href*='/workspace/student/portfolio/']").first().click().catch(() => {}); await ready(student);
await film(student, "student-feedback-passage");
await open(student, "/workspace/student/feedback");
await press(student, "Mark as done", "Done · undo");

}
if (from <= 7) {
part("7. Revise, second round, final (student and advisor)");
await open(student, "/workspace/student/portfolio");
await press(student, "Send for feedback", "Your advisor is reading it");
await tab(advisor, "advisor", "feedback");
const second = await ai(advisor, "Feedback first pass");
await second.panel.getByRole("button", { name: "Add to the round" }).click();
await advisor.getByText(/AI suggestions to decide on/).waitFor(); await advisor.waitForTimeout(1500);
await button(advisor, "Keep").click(); await advisor.waitForTimeout(2500);
await button(advisor, "Release feedback").click(); await advisor.waitForTimeout(4000);
await open(student, "/workspace/student/portfolio");
await press(student, "Submit final portfolio", "Your final portfolio is submitted.");

}
if (from <= 8) {
part("8. Final checklist (advisor, with AI)");
await tab(advisor, "advisor", "checklist");
const check = await ai(advisor, "Final checklist");
says("  finds the missing student number", /student number|T-ID|cover/i.test(check.text));
await shot(advisor, "advisor-checklist-ai");
await film(advisor, "checklist-ai", aiPanel(advisor, "Final checklist"));
await film(advisor, "checklist-items", "Final checklist");
for (const item of await advisor.locator("main form:has(input[name=key])").all()) { await item.locator("label").filter({ hasText: "OK" }).click(); await autosaved(advisor); }
await press(advisor, "Send for approval", "Final checklist").catch(() => {});
await advisor.waitForTimeout(3000);

}
if (from <= 9) {
part("9. Approval and assessors (manager, with AI)");
await open(manager, "/workspace/manager/approvals");
ok("it's in the approvals list", /Alex Morgan/.test(await body(manager)));
await tab(manager, "manager", "approval");
const approval = await ai(manager, "Approval brief");
ok("  names each assessor once", /Jordan Rivera/.test(approval.text) && /Kai Thompson/.test(approval.text) && !/Assessor [A-Z]\b/.test(approval.text));
await shot(manager, "manager-approval-ai");
await film(manager, "approval-ai", aiPanel(manager, "Approval brief"));
await film(manager, "approval-assessors", "Assessor fit");
await press(manager, "Approve", "Choose the two assessors");
const pick = async (name: string, who: string) => { const sel = manager.locator(`select[name=${name}]`); const value = await sel.locator("option").filter({ hasText: who }).first().getAttribute("value"); await sel.selectOption(value!); };
await pick("chair", "Jordan Rivera"); await pick("writer", "Kai Thompson");
await film(manager, "approval-assign", "Choose the two assessors");
await press(manager, "Assign assessors", "Assessors");
await manager.waitForTimeout(2000);

}
if (from <= 10) {
part("10. Private ratings (both assessors)");
async function rate(p: Page, pattern: string[]) {
  await tab(p, "assessor", "worksheet");
  const forms = await p.locator("main form:has(input[name=criterion])").all();
  for (const [i, f] of forms.entries()) { const v = pattern[i % pattern.length]; await f.locator("label").filter({ hasText: new RegExp(`^${v}$`) }).first().click(); await f.locator("textarea").fill(v === "I" ? "Lists tools; no learning shown." : "Clear example with the reason for the choice."); await p.waitForTimeout(900); }
  await autosaved(p);
  return forms.length;
}
await tab(chair, "assessor", "worksheet");
const map = await ai(chair, "Evidence map");
says("  flags 3541-2 as thin", /3541-2/.test(map.text));
says("  gives no ratings", !/\b(rated?|rating|score)\b.{0,20}\b(O|S|I)\b/.test(map.text));
await shot(chair, "assessor-evidence-map");
await film(chair, "evidence-map", aiPanel(chair, "Evidence map"));
await aiPanel(chair, "Evidence map").locator("summary", { hasText: "See exactly what was sent" }).click().catch(() => {});
await film(chair, "masked-text", aiPanel(chair, "Evidence map").locator("pre"));
await aiPanel(chair, "Evidence map").locator("summary", { hasText: "See exactly what was sent" }).click().catch(() => {});
ok("thirteen outcomes rated by the chair", (await rate(chair, ["S", "O", "S", "S", "S", "I", "S", "O", "S", "S", "S", "S", "S"])) === 13);
await film(chair, "worksheet", "Rubric worksheet");
await press(chair, "Submit my ratings", "Your ratings are submitted");
await open(manager, `/workspace/manager/cases/${REF}?tab=ratings`);
await film(manager, "ratings-private");
ok("the manager can't see ratings while one is out", /Still private/.test(await body(manager)));
await tab(writer, "assessor", "prepare");
ok("the writer can't see the chair's ratings yet", /board opens when you've both submitted/.test(await body(writer)) && !/side by side/.test(await body(writer)));
await rate(writer, ["S", "S", "S", "S", "O", "I", "S", "S", "S", "I", "S", "S", "S"]);
await press(writer, "Submit my ratings", "Your ratings are submitted");
await tab(writer, "assessor", "prepare");
ok("both see both now", /side by side/.test(await body(writer)));
const q = await ai(writer, "Interview questions");
await button(writer, "Add").click(); await writer.waitForTimeout(2500);
await button(writer, "Add").click(); await writer.waitForTimeout(2500);
// The question board: the first two questions become the chair's and the writer's, then each locks.
const slots = writer.locator("main select[name=slot]");
for (const [i, slot] of (["chair", "writer"] as const).entries()) if ((await slots.count()) > i) { await slots.nth(i).selectOption(slot); await autosaved(writer); }
await shot(writer, "assessor-prepare");
await film(writer, "prepare-compare");
await film(writer, "prepare-questions-ai", aiPanel(writer, "Interview questions"));
await film(writer, "prepare-questions", writer.locator("main h2", { hasText: /^3\. Questions for each/ }));
void q;
await press(writer, "Lock the final questions", "You locked them");
await tab(chair, "assessor", "prepare");
ok("the chair sees the writer's lock", /has locked them/.test(await body(chair)));
await press(chair, "Lock the final questions", "Both assessors locked the questions").catch(() => {});

}
if (from <= 11) {
part("11. Interview (advisor and assessors)");
await tab(advisor, "advisor", "interview");
// The walk books a person by Zoom (the AI interview needs a real camera and photo ID: npm run ai-interview tests it).
await advisor.locator("summary", { hasText: "book an interview with a person" }).click();
await advisor.fill("input[name=at]", `${new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)}T10:00`);
await film(advisor, "interview-book", "Set up the interview");
await press(advisor, "Book interview", "Interview booked");
ok("booked in Pacific time", /10:00 a\.m\./.test(await body(advisor)));
await open(student, "/workspace/student/interview");
ok("the student sees the time", /10:00 a\.m\./.test(await body(student)));
await tab(chair, "assessor", "interview");
ok("the interview can't finish before identity is confirmed", await button(chair, "Interview completed").isDisabled());
await tab(advisor, "advisor", "interview");
await film(advisor, "interview-identity", "Confirm the student's identity");
await press(advisor, "Identity confirmed", /Confirmed: Photo ID/);
await tab(chair, "assessor", "interview");
await chair.locator("main form:has(textarea[name=body]) textarea").first().fill("Explained the food-bank rebuild and what changed afterwards."); await autosaved(chair);
await shot(chair, "assessor-interview");
await press(chair, "Interview completed"); await chair.waitForTimeout(2500);

}
if (from <= 12) {
part("12. Final ratings, credit and report (assessors, with AI)");
await tab(writer, "assessor", "consensus");
for (const [i, f] of (await writer.locator("main form:has(input[name=criterion])").all()).entries()) { await f.locator("label").filter({ hasText: new RegExp(`^${i === 5 ? "I" : i % 4 ? "S" : "O"}$`) }).first().click(); await writer.waitForTimeout(900); }
await autosaved(writer);
await tab(writer, "assessor", "consensus");
await film(writer, "final-ratings");
for (const box of await writer.locator("input[name=courses]").all()) await box.check();
await writer.fill("input[type=number][name=lower]", "3"); await writer.fill("input[type=number][name=upper]", "3");
await writer.fill("textarea[name=reason]", filmDir ? "Twelve of thirteen outcomes rated satisfactory or outstanding. The server administration outcome was not substantiated." : "Twelve of thirteen outcomes rated satisfactory or outstanding. Telling web technologies apart was not substantiated.");
await press(writer, "Save recommendation", "Recommendation saved.").catch(() => {});
await writer.waitForTimeout(1500);
await tab(writer, "assessor", "report");
const draft = await ai(writer, "Report draft");
await draft.panel.getByRole("button", { name: "Use this draft" }).click(); await writer.waitForTimeout(3000);
ok("  the draft fills the report", (await writer.locator("textarea[name=summary]").inputValue()).length > 100);
await shot(writer, "assessor-report-draft");
await film(writer, "report-draft-ai", aiPanel(writer, "Report draft"));
await film(writer, "report-draft-form", writer.locator("main h2", { hasText: /^Assessment report$/ }));
await press(writer, "Send to the chair", "With the chair");
await tab(chair, "assessor", "report");
await press(chair, "Submit the report"); await chair.waitForTimeout(3000);

}
if (from <= 13) {
part("13. Log, review, decide, release");
await tab(advisor, "advisor", "result");
ok("the advisor sees the report but not the award", /Assessment report/.test(await body(advisor)) && !/Recommended credit/.test((await body(advisor)).replace("The recommended credit", "")));
await press(advisor, "Log the report"); await advisor.waitForTimeout(2500);
await tab(manager, "manager", "report");
await ai(manager, "Report check");
await shot(manager, "manager-report-check");
await film(manager, "report-check", aiPanel(manager, "Report check"));
await press(manager, "Endorse"); await manager.waitForTimeout(3000);
await tab(director, "director", "decision");
await ai(director, "Decision brief");
await shot(director, "director-decision-brief");
await film(director, "decision-ai", aiPanel(director, "Decision brief"));
await film(director, "decision-form", "Recommended by the assessors");
await director.fill("textarea[name=reason]", "I agree with the assessors' recommendation.");
await press(director, "Record the decision", "Release the result");
await open(student, "/workspace/student/result");
ok("the student sees nothing before release", /Not released yet/.test(await body(student)));
await tab(director, "director", "decision");
await press(director, "Release the result", /Released/);
await open(student, "/workspace/student/result");
ok("the student sees the result", /3 lower-level and 3 upper-level credits/.test(await body(student)));
await shot(student, "student-result");
await film(student, "student-result");
await film(student, "student-result-ratings", student.locator("main h2", { hasText: /^Ratings$/ }));
await tab(advisor, "advisor", "result");
await film(advisor, "credit-request", "Credit entry");
await press(advisor, /sent this to Records/, "Records has entered the credit");
await press(advisor, "Records has entered the credit"); await advisor.waitForTimeout(3000);
await open(advisor, `/workspace/advisor/cases/${REF}`);
ok("the case is closed with the credit recorded", /Credit is recorded/.test(await body(advisor)));

}
if (from <= 14) {
part("14. Admin");
await open(admin, "/workspace/admin/ai-activity");
ok("the AI activity is there, without content", (mock || /gemini/i.test(await body(admin))) && /PLAR-2026-101/.test(await body(admin)));
await shot(admin, "admin-ai-activity");

}
part("");
await browser.close();
finish();
/** Prints the times and the outcome, and ends (Playwright closes the browser on exit). */
function finish(): never {
console.log("\nTime at each step (automated, so clicking is instant; a person takes longer)");
for (const [t, s] of times) console.log(`  ${s.toFixed(0).padStart(4)} s  ${t}`);
if (problems.length) console.log(`\nBrowser errors:\n  ${[...new Set(problems)].join("\n  ")}`);
console.log(failed ? `\n${failed} failed` : until < Infinity ? `\nPassed, up to part ${until}` : "\nThe whole walk passed");
process.exit(failed || problems.length ? 1 : 0);
}
