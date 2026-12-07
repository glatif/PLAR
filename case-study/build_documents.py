"""Builds the case study's files into case-study/files. Run: python3 case-study/build_documents.py"""
import html, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from docx import Document
from docx.shared import Pt
from pypdf import PdfWriter
import content as c

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "files")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
CSS = """@page{size:Letter;margin:22mm 20mm}body{font:11.5px/1.6 Geist,-apple-system,Helvetica,sans-serif;color:#1d1d1f}
h1{font:600 24px/1.2 Lora,Georgia,serif;letter-spacing:-.02em;margin:0 0 6px}h2{font-size:14px;margin:20px 0 6px;color:#8a3b0f}p{margin:0 0 9px}
.k{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#a8470b;font-weight:600}.m{color:#6b6b70}
table{border-collapse:collapse;width:100%;font-size:11px}td,th{border-bottom:1px solid #e5e2dc;padding:5px 6px;text-align:left;vertical-align:top}th{color:#6b6b70;font-weight:600}
pre{background:#f7f6f3;border-radius:8px;padding:10px 12px;font:10px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap}ul,ol{margin:0 0 9px 18px;padding:0}li{margin:0 0 3px}
.s{margin-top:22px;border-top:1px solid #e5e2dc;padding-top:8px;font-size:9.5px;color:#6b6b70}"""
FOOT = "Synthetic sample for testing the PLAR platform. Not a real person, company or record."

def inline(t): return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", html.escape(t))
def md(t):
    out, lst = [], None
    for line in t.strip().split("\n"):
        m = re.match(r"^(#{1,3}) (.*)", line); b = re.match(r"^- (.*)", line); n = re.match(r"^\d+\. (.*)", line)
        if lst and not (b or n): out.append(f"</{lst}>"); lst = None
        if m: out.append(f"<h{len(m[1])}>{inline(m[2])}</h{len(m[1])}>")
        elif b or n:
            want = "ul" if b else "ol"
            if lst != want: out.append(f"<{want}>"); lst = want
            out.append(f"<li>{inline((b or n)[1])}</li>")
        elif line.strip(): out.append(f"<p>{inline(line)}</p>")
    if lst: out.append(f"</{lst}>")
    return "".join(out)

jobs = []
def pdf(name, body):
    title = os.path.splitext(os.path.basename(name))[0].replace("-", " ")
    doc = f"<!doctype html><meta charset=utf-8><title>{html.escape(title)}, {c.STUDENT['name']} (synthetic sample)</title><style>{CSS}</style>{body}<p class=s>{FOOT}</p>"
    jobs.append((name, doc))
def render(job):
    name, doc = job; path = os.path.join(OUT, name); os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        src = os.path.join(t, "d.html"); open(src, "w", encoding="utf8").write(doc)
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={t}/p", f"--print-to-pdf={path}", "file://" + src], check=True, capture_output=True, timeout=90)
    return name

def docx(name, text):
    d = Document(); st = d.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(11)
    for line in text.strip().split("\n"):
        m = re.match(r"^(#{1,3}) (.*)", line); b = re.match(r"^- (.*)", line); n = re.match(r"^\d+\. (.*)", line)
        if m: d.add_heading(m[2], level=len(m[1])); continue
        if not line.strip(): continue
        p = d.add_paragraph(style="List Bullet" if b else "List Number" if n else None)
        for i, part in enumerate(re.split(r"\*\*(.+?)\*\*", (b or n)[1] if (b or n) else line)):
            if part: p.add_run(part).bold = bool(i % 2)
    d.core_properties.author = c.STUDENT["name"]
    path = os.path.join(OUT, name); os.makedirs(os.path.dirname(path), exist_ok=True); d.save(path)

BODIES = {
"1": "<h2>Before we build</h2><ol><li>Who is in a hurry here, and what is the one thing they came for?</li><li>Does the page make sense with no style sheet?</li><li>What happens if an image or script does not load?</li><li>Can it be used with a keyboard only? At 200% text size?</li><li>What is the smallest phone our client's members own?</li></ol><h2>Changes</h2><p>March 2023: first version. November 2023: added text size after a member complained. June 2025: moved the hurry question to first place, because it settles most of the others.</p>",
"2": "<h2>Note A: community hall brochure</h2><p>Changes monthly, edited by one volunteer, read on phones. Decision: static pages. Rejected: single-page application (slow first view, volunteer cannot edit).</p><h2>Note B: tool library</h2><p>Stock changes all day and two people may ask for the same drill. Decision: server pages with a small script for availability. Rejected: static with a nightly rebuild (wrong for most of the day).</p>",
"3": "<h2>Source (part)</h2><pre>&lt;main&gt;\n  &lt;h1&gt;Volunteer shifts&lt;/h1&gt;\n  &lt;!-- Shift list: copy one &lt;li&gt; and change the words --&gt;\n  &lt;ul class=\"shifts\"&gt;\n    &lt;li&gt;&lt;h2&gt;Saturday morning&lt;/h2&gt;&lt;p&gt;3 places left&lt;/p&gt;&lt;/li&gt;\n  &lt;/ul&gt;\n&lt;/main&gt;</pre><pre>:root { --space: 1rem; --ink: #222; --brand: #0a6b4f }\n.shifts { display: grid; gap: var(--space);\n  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)) }</pre><p>Page weight 38 KB. First view 0.8 s on a slow phone.</p>",
"4": "<table><tr><th>Page</th><th>Validator</th><th>Keyboard</th><th>Contrast</th></tr><tr><td>Shifts</td><td>0 errors</td><td>Pass</td><td>7.2 : 1</td></tr><tr><td>Sign up</td><td>0 errors, 1 warning</td><td>Pass</td><td>6.9 : 1</td></tr><tr><td>Contact</td><td>1 error (fixed May 12)</td><td>Pass</td><td>7.2 : 1</td></tr></table>",
"5": "<pre>const plans = [\n  { id: 'single', monthly: 24 },\n  { id: 'family', monthly: 39, perChild: 4 },\n];\n// One place that knows the current choice; the page is redrawn from it.\nlet state = { plan: 'single', children: 0 };\nfunction total({ plan, children }) {\n  const p = plans.find((x) =&gt; x.id === plan);\n  return p.monthly + (p.perChild ?? 0) * children;\n}\nform.addEventListener('input', (e) =&gt; { state = { ...state, [e.target.name]: e.target.value }; draw(); });\nfunction draw() { out.textContent = `$${total(state)} a month`; }  // out has aria-live=\"polite\"</pre>",
"6": "<ol><li>This listener is added again on every redraw. What happens on the third click? Try one listener on the list instead.</li><li>The total lives in two places. Which one is right if they differ?</li><li>When the panel opens, where does focus go? Someone using a screen reader won't know it opened.</li><li>Good: the form still posts without script. Keep that.</li></ol>",
"7": "<h2>Brief</h2><p>Volunteers phone to ask which shifts are full. Let them see it, and sign up, on a phone, in under a minute.</p><h2>Paper test, five volunteers</h2><p>Sketches A and B: four of five looked for \"Available\" and missed \"Open\". Sketch C, with the number of places left: five of five.</p><h2>Handover</h2><p>The coordinator stopped at three places. Guide changed at steps 2, 5 and 6.</p><h2>What I would do differently</h2><p>Ask for real content first, and agree how to measure success.</p>",
"8": "<h2>What happened</h2><p>September 14, 2023. A member paid once and was charged twice. The connection dropped after our server finished, and the browser repeated the request.</p><h2>Fix</h2><pre>DB::transaction(function () use ($key, $member, $amount) {\n    if (Payment::where('request_key', $key)-&gt;lockForUpdate()-&gt;exists()) return;\n    Payment::create(['request_key' =&gt; $key, 'member_id' =&gt; $member-&gt;id, 'amount' =&gt; $amount]);\n});</pre><p>At each border: late, missing, repeated, hostile?</p>",
"9": "<pre>.calendar { display: grid; container-type: inline-size;\n  grid-template-areas: 'days times' 'days summary' }\n@container (max-width: 34rem) { .calendar { grid-template-areas: 'days' 'times' 'summary' } }\n@media (prefers-reduced-motion: reduce) { .calendar * { transition: none } }</pre><p>Screens at 360, 768 and 1280 pixels: day list, times and summary keep the same reading order.</p>",
"10": "<table><tr><th>Phone</th><th>First view before</th><th>After</th></tr><tr><td>Mid-range, 2021</td><td>4.1 s</td><td>1.7 s</td></tr><tr><td>Low-end, 2019</td><td>7.9 s</td><td>3.2 s</td></tr><tr><td>Recent</td><td>1.6 s</td><td>0.9 s</td></tr></table>",
"11": "<h2>Before</h2><pre>setcookie('login', md5($user['email']));  // predictable</pre><h2>After</h2><pre>if (!password_verify($given, $user-&gt;password_hash)) { $limiter-&gt;hit($ip); abort(401); }\nsession_regenerate_id(true);\n$_SESSION['user_id'] = $user-&gt;id;\nsetcookie(session_name(), session_id(), ['httponly' =&gt; true, 'secure' =&gt; true, 'samesite' =&gt; 'Lax']);</pre>",
"12": "<pre>public function renewDue(CarbonImmutable $today): int\n{\n    return DB::transaction(fn () =&gt; Membership::with('plan')-&gt;dueOn($today)-&gt;get()\n        -&gt;each(fn ($m) =&gt; $m-&gt;renew($today))-&gt;count());\n}\n\n/** @test */\npublic function it_renews_once_even_if_run_twice() { /* ... */ }</pre><h2>Review</h2><p>D.W.: What if a plan was deleted? A.M.: Good catch. Added a restricted key and a test.</p>",
"13": "<pre>CREATE TABLE bookings (\n  id BIGINT PRIMARY KEY AUTO_INCREMENT,\n  space_id BIGINT NOT NULL REFERENCES spaces(id),\n  member_id BIGINT NOT NULL REFERENCES members(id),\n  starts_at DATETIME NOT NULL, cancelled_at DATETIME NULL,\n  UNIQUE KEY one_active (space_id, starts_at, cancelled_at)\n);\nCREATE INDEX space_start ON bookings (space_id, starts_at);</pre><p>Report query: 11.2 s reading 1.4 million rows; after the index 0.08 s reading 312 rows. Inserts about 6% slower.</p>",
"14": "<table><tr><th>Decision</th><th>Rejected</th><th>Why</th></tr><tr><td>One scope for every query, per organisation</td><td>A filter in each query</td><td>Forgotten twice in testing</td></tr><tr><td>Run old and new booking screens together for a month</td><td>Switch overnight</td><td>Found the daylight-saving error</td></tr><tr><td>Model, view, controller over eight months</td><td>Rewrite</td><td>Eleven organisations depend on it daily</td></tr></table>",
"15": "<pre>let current;\nasync function loadTimes(space) {\n  current?.abort();\n  const mine = (current = new AbortController());\n  showWaitingAfter(300, mine.signal);\n  try {\n    const res = await fetch(`/spaces/${space}/times`, { signal: mine.signal });\n    if (!res.ok) throw new Error(res.status);\n    if (mine === current) draw(await res.json());\n  } catch (e) { if (e.name !== 'AbortError') showProblem(); }\n}</pre><p>Changing space: 3.0 s before, 0.34 s after (mid-range phone, median of 20).</p>",
"17": "<table><tr><th>Site</th><th>Dates</th><th>My part</th></tr><tr><td>Bike shop (freelance)</td><td>Jan to Apr 2021</td><td>All</td></tr><tr><td>Food bank volunteer pages</td><td>Jan to Apr 2022</td><td>All</td></tr><tr><td>Booking product: calendar</td><td>2023 to now</td><td>Interface and availability requests</td></tr><tr><td>Booking product: tables</td><td>2023 to 2024</td><td>Designed with one other developer</td></tr><tr><td>Eight client sites</td><td>2021 to 2026</td><td>Design and build; photographs by others</td></tr></table>",
"18": "<h2>Two hours, ages 12 to 15</h2><ol><li>Draw your room as boxes inside boxes. That is a page.</li><li>Build it with headings, lists and one picture.</li><li>Make a light switch: one button, one fact (on or off), and the page redrawn from the fact.</li><li>Swap seats and use each other's page with the keyboard only.</li></ol>",
}

os.makedirs(OUT, exist_ok=True)
# The student's files follow the portfolio's parts (2026-12-08): cover letter, resume, Demonstration of Learning,
# evidence and reference letters, all PDF except the resume. Files from the earlier layout are removed.
STU = os.path.join(OUT, "1-student")
for old in ["Cover-letter.docx", "Table-of-contents.docx", "Evidence-list.docx"] + [f"Responses-{k['code'].replace(' ', '-')}.docx" for k in c.COURSES]:
    if os.path.exists(os.path.join(STU, old)): os.remove(os.path.join(STU, old))
shutil.rmtree(os.path.join(STU, "evidence"), ignore_errors=True)
pdf("1-student/Cover-letter.pdf", md(c.COVER_LETTER))
docx("1-student/Resume.docx", c.RESUME)
for k in c.COURSES:
    t = f"# Demonstration of Learning: {k['code']} {k['title']}\n\n" + "\n\n".join(f"## Outcome {code}: {title}\n\n{c.RESPONSES[code]}" for code, title, _ in k["outcomes"])
    pdf(f"1-student/Demonstration-of-Learning-{k['code'].replace(' ', '-')}.pdf", md(t))
pdf("1-student/Statement-of-Authenticity.pdf", f"<p class=k>Statement of Authenticity and Confidentiality</p><h1>{c.STUDENT['name']}</h1><p>I confirm that this portfolio is entirely my own work, that the evidence is genuine, and that I have permission to share it. I have removed personal details of other people.</p><p>Signed: <b>{c.STUDENT['name']}</b></p><p class=m>The platform asks for this signature online; this page is for reference.</p>")
# Evidence: one page per piece, then joined into two PDFs (a portfolio takes up to 10 evidence files).
# Piece 16, the letter of reference, is its own file under reference letters.
EVIDENCE_FILES = {"1-student/Evidence-1-to-9.pdf": [n for n, *_ in c.EVIDENCE if int(n) <= 9], "1-student/Evidence-10-to-18.pdf": [n for n, *_ in c.EVIDENCE if int(n) >= 10 and n != "16"]}
for n, t, o, d in c.EVIDENCE:
    if n == "16":
        pdf("1-student/Reference-letter-Mapleframe-Labs.pdf", f"<p class=k>Letter of reference</p><h1>{html.escape(t)}</h1>{md(c.REFERENCE_LETTER)}")
        continue
    pdf(f"_pieces/{int(n):02d}.pdf", f"<p class=k>Evidence {n} · supports outcomes {', '.join(o)}</p><h1>{html.escape(t)}</h1><p class=m>{html.escape(d)}</p>{BODIES[n]}")
for k in c.COURSES:
    rows = "".join(f"<tr><td><b>{code}</b></td><td><b>{html.escape(a)}</b><br>{html.escape(b)}</td></tr>" for code, a, b in k["outcomes"])
    pdf(f"2-university/{k['code'].replace(' ', '-')}-course-outline.pdf", f"<p class=k>Course outline · {k['credits']} credits · {k['level']} level</p><h1>{k['code']} {html.escape(k['title'])}</h1><p>{html.escape(k['description'])}</p><p><b>Recommended first:</b> {k['recommended']}</p><h2>Learning outcomes</h2><table>{rows}</table><h2>Topics</h2><p>{', '.join(k['topics'])}.</p><h2>How the course is graded</h2><ul>{''.join(f'<li>{a}</li>' for a in k['assessments'])}</ul><p class=m>Paraphrased from TRU's public course page, {k['source_url']}, read on 24 November 2026. Check the live page before relying on it.</p>")
plan = "".join(f"<tr><td><b>{a}</b></td><td>{html.escape(b)}</td><td>{'Upper' if l == 'upper' else 'Lower'}</td><td>{s.replace('_', ' ')}</td><td>{html.escape(n)}</td></tr>" for a, b, l, _, s, n in c.PLAN)
pdf("2-university/Program-Plan-BCS.pdf", f"<p class=k>Program Plan · sample</p><h1>Bachelor of Computing Science</h1><p>{c.STUDENT['name']} · {c.STUDENT['t_id']} · 120 credits, at least 45 upper level, at least 15 at TRU.</p><table><tr><th>Course</th><th>Title</th><th>Level</th><th>Status</th><th>Note</th></tr>{plan}</table><p class=m>A simplified sample based on TRU's public program page, {c.PROGRAM_URL}. Electives are not listed.</p>")
with ThreadPoolExecutor(4) as ex: done = list(ex.map(render, jobs))
for name, numbers in EVIDENCE_FILES.items():
    w = PdfWriter()
    for n in numbers: w.append(os.path.join(OUT, "_pieces", f"{int(n):02d}.pdf"))
    w.add_metadata({"/Title": f"Evidence {numbers[0]} to {numbers[-1]}, {c.STUDENT['name']} (synthetic sample)"})
    with open(os.path.join(OUT, name), "wb") as f: w.write(f)
shutil.rmtree(os.path.join(OUT, "_pieces"))
open(os.path.join(HERE, "README.md"), "w").write(f"""# Case study: Alex Morgan (synthetic)

Alex taught themself web design, has five years at a fictional Toronto startup, and asks for credit for **COMP 2681** and **COMP 3541** in TRU's Bachelor of Computing Science. Everything about Alex is made up; the two courses are real and paraphrased from TRU's public pages.

- `files/1-student/`: what the student uploads, one file per portfolio part (all PDF except the Word resume): cover letter, resume, two Demonstration of Learning files (one per course), 17 pieces of evidence in two PDFs, and a reference letter.
- `files/2-university/`: the two course outlines and a sample Program Plan.
- `content.py` is the source; `python3 build_documents.py` rebuilds the files.

## Gaps planted on purpose

A good first pass, by a person or by AI, should notice these:

| Where | What |
|---|---|
""" + "\n".join(f"| {a} | {b} |" for a, b in c.PLANTED) + "\n")
print(len(done), "PDFs")
