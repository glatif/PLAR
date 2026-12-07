"""Writes files/2-university/Degree-Works-Alex-M.pdf: a degree audit for the test student Alex M., the same
plan as the case study's Alex Morgan, for the advisor to upload at the credit-room check.

SYNTHETIC. The student, the ID, the grades and the dates are made up; the courses are TRU's (see content.py).
The layout is a generic degree audit (requirement blocks, complete / in progress / still needed), not a copy of
any real system's screen. Run: python3 case-study/build_degree_works.py   (then `npm run docs` in web/).
"""
import html, os, subprocess, tempfile
import content as c

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "files", "2-university", "Degree-Works-Alex-M.pdf")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

STUDENT = dict(name="Alex M.", id="T00612399", program="Bachelor of Computing Science", campus="Open Learning", catalog="2024-2025", advisor="Sam Patel", audit="November 30, 2026")
TERMS = {"COMP 1131": "Winter 2025", "COMP 1231": "Fall 2025", "MATH 1701": "Winter 2025", "ENGL 1101": "Fall 2025", "CMNS 1291": "Winter 2026", "COMP 2131": "Winter 2026", "ECON 1901": "Transfer 2025", "COMP 2231": "Fall 2026", "MATH 1651": "Fall 2026"}
plan = {code: (title, level, area, status, note) for code, title, level, area, status, note in c.PLAN}

CSS = """@page{size:Letter;margin:16mm 15mm}body{font:10.5px/1.45 Geist,-apple-system,Helvetica,sans-serif;color:#1d1d1f;margin:0}
h1{font:600 20px/1.2 Lora,Georgia,serif;letter-spacing:-.02em;margin:0}.k{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:#a8470b;font-weight:600;margin:0 0 4px}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1d1d1f;padding-bottom:8px;margin-bottom:10px}.m{color:#6b6b70}
.id{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 14px;background:#f7f6f3;border-radius:8px;padding:9px 12px;margin-bottom:12px}.id b{display:block;font-size:8.5px;color:#6b6b70;font-weight:600;text-transform:uppercase;letter-spacing:.05em}
.bar{height:10px;border-radius:5px;background:#e8e5df;overflow:hidden;margin:4px 0 2px}.bar span{display:block;height:100%;background:#c2550a}
.block{border:1px solid #e5e2dc;border-radius:8px;margin:0 0 10px;break-inside:avoid}.block h2{display:flex;justify-content:space-between;font-size:11.5px;margin:0;padding:7px 10px;background:#faf9f7;border-bottom:1px solid #e5e2dc;border-radius:8px 8px 0 0}
table{border-collapse:collapse;width:100%}td{padding:4px 10px;border-bottom:1px solid #f0ede8;vertical-align:top}tr:last-child td{border-bottom:0}
.st{white-space:nowrap;font-weight:600}.ok{color:#1d7a3e}.ip{color:#a86b00}.no{color:#b3261e}.c{text-align:right;white-space:nowrap}
.legend{display:flex;gap:16px;font-size:9.5px;margin:2px 0 10px}.s{margin-top:12px;border-top:1px solid #e5e2dc;padding-top:6px;font-size:8.5px;color:#6b6b70}"""

MARK = {"completed": ("ok", "✓ Complete"), "transfer": ("ok", "✓ Transfer (T)"), "in_progress": ("ip", "◐ In progress (IP)"), "remaining": ("no", "☐ Still needed")}

def row(code):
    title, level, area, status, note = plan[code]
    cls, label = MARK[status]
    grade = note if status == "completed" else ("T" if status == "transfer" else ("IP" if status == "in_progress" else ""))
    term = TERMS.get(code, "")
    return f"<tr><td class='st {cls}'>{label}</td><td><b>{code}</b> {html.escape(title)}</td><td>{grade}</td><td>{term}</td><td class=c>3</td></tr>"

def block(title, need, codes, extra=""):
    done = sum(plan[k][3] in ("completed", "transfer") for k in codes) * 3
    state = "ok" if done >= need else "no"
    head = f"<h2><span>{title}</span><span class='{state}'>{'✓ Complete' if done >= need else f'Still needed: {need - done} credits'} · {need} required</span></h2>"
    return f"<div class=block>{head}<table>{''.join(row(k) for k in codes)}{extra}</table></div>"

lower_core = ["COMP 1131", "COMP 1231", "COMP 2131", "COMP 2161", "COMP 2211", "COMP 2231", "COMP 2681", "COMP 2921"]
upper_core = ["COMP 3261", "COMP 3271", "COMP 3411", "COMP 3451", "COMP 3521", "COMP 3541", "COMP 3611", "COMP 3711", "COMP 4911"]
math_writing = ["MATH 1701", "MATH 1651", "ENGL 1101", "CMNS 1291"]
applied = sum(3 for v in plan.values() if v[3] in ("completed", "transfer", "in_progress"))
complete = sum(3 for v in plan.values() if v[3] in ("completed", "transfer"))
pct = round(100 * applied / 120)

body = f"""
<div class=top><div><p class=k>Degree audit · sample for testing</p><h1>{STUDENT['program']}</h1></div><div class=m style="text-align:right">Audit run {STUDENT['audit']}<br>What-if: none</div></div>
<div class=id>
 <div><b>Student</b>{STUDENT['name']}</div><div><b>ID</b>{STUDENT['id']}</div><div><b>Program</b>{STUDENT['program']}</div><div><b>Campus</b>{STUDENT['campus']}</div>
 <div><b>Catalog year</b>{STUDENT['catalog']}</div><div><b>Status</b>Part time, active</div><div><b>Advisor</b>{STUDENT['advisor']}</div><div><b>Overall GPA</b>2.94</div>
</div>
<p style="margin:0"><b>Degree progress</b> <span class=m>· requirements and credits applied, including in-progress courses</span></p>
<div class=bar><span style="width:{pct}%"></span></div>
<p class=m style="margin:0 0 10px">{applied} of 120 credits applied ({complete} complete, {applied - complete} in progress) · {pct}%</p>
<div class=legend><span class=ok>✓ Complete</span><span class=ip>◐ In progress</span><span class=no>☐ Still needed</span><span class=m>T = transfer credit · IP = in progress</span></div>

<div class=block><h2><span>Degree requirements</span><span class=no>Incomplete</span></h2><table>
<tr><td class='st no'>☐ Still needed</td><td>Total credits: 120 required</td><td colspan=2>{120 - applied} still needed after in-progress courses</td><td class=c>{applied}/120</td></tr>
<tr><td class='st no'>☐ Still needed</td><td>Upper-level credits (3000 and 4000 level): 45 required</td><td colspan=2>None complete yet</td><td class=c>0/45</td></tr>
<tr><td class='st ok'>✓ Complete</td><td>Credits taken at TRU: 15 required</td><td colspan=2>{complete - 3} complete</td><td class=c>{complete - 3}/15</td></tr>
<tr><td class='st ok'>✓ Complete</td><td>Minimum overall GPA 2.00</td><td colspan=2>2.94</td><td class=c></td></tr>
</table></div>

{block("Computing Science core, lower level", 24, lower_core)}
{block("Computing Science core, upper level", 27, upper_core)}
{block("Mathematics and communication", 12, math_writing)}
{block("Non-science electives", 6, ["ECON 1901"], "<tr><td class='st no'>☐ Still needed</td><td>3 more credits, any non-science subject (1000 level or above)</td><td></td><td></td><td class=c>3</td></tr>")}
<div class=block><h2><span>General electives</span><span class=no>Still needed: 24 credits · 24 required</span></h2><table>
<tr><td class='st no'>☐ Still needed</td><td>24 credits of electives, any subject; at least 9 of them upper level</td><td></td><td></td><td class=c>0/24</td></tr></table></div>

<div class=block><h2><span>In progress</span><span class=ip>{applied - complete} credits</span></h2><table>
{row("COMP 2231")}{row("MATH 1651")}</table></div>

<div class=block><h2><span>Notes</span><span></span></h2><table>
<tr><td class=m style="width:110px">Nov 2, 2026</td><td>Student asked about PLAR credit for COMP 2681 and COMP 3541. Both still needed above. COMP 2231 is recommended before COMP 3541 and is in progress this term.</td></tr>
<tr><td class=m>Mar 14, 2025</td><td>ECON 1901 transferred from a Business Foundations certificate (Lakeshore Sample College).</td></tr></table></div>
<p class=s>SYNTHETIC SAMPLE for testing the PLAR platform. Alex M. is not a real student, and this is not a university record. A generic degree-audit layout; course codes and titles are from TRU's public program page.</p>
"""

doc = f"<!doctype html><meta charset=utf-8><title>Degree audit, {STUDENT['name']} (sample for testing)</title><style>{CSS}</style>{body}"
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with tempfile.TemporaryDirectory() as t:
    src = os.path.join(t, "d.html"); open(src, "w", encoding="utf8").write(doc)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={t}/p", f"--print-to-pdf={OUT}", "file://" + src], check=True, capture_output=True, timeout=90)
print(OUT)
