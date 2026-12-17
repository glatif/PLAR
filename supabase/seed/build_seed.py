"""Writes supabase/seed.sql: twelve weeks of synthetic PLAR activity, plus the Alex Morgan case study.
Run: python3 supabase/seed/build_seed.py   (also writes harness/src/expected.ts, which npm run check uses)
SYNTHETIC ONLY. Never load this into a project that holds real student information."""
import json, os, random, sys, uuid
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [HERE, os.path.join(ROOT, "case-study")]
import content as cs, text as T
random.seed(20261124)
R = random.Random(7)
out = []
class Raw(str): pass
def q(v):
    if v is None: return "null"
    if isinstance(v, Raw): return str(v)
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, (dict,)): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, (list, tuple)): return "array[" + ",".join(q(x) for x in v) + "]::text[]" if v else "'{}'::text[]"
    return "'" + str(v).replace("'", "''") + "'"
def insert(table, rows):
    if not rows: return
    cols = list(rows[0])
    for i in range(0, len(rows), 150):
        out.append(f"insert into {table} ({', '.join(cols)}) values\n" + ",\n".join("(" + ", ".join(q(r[c]) for c in cols) + ")" for r in rows[i:i + 150]) + ";")
def uid(*a): return str(uuid.uuid5(uuid.NAMESPACE_URL, "plar-seed/" + "/".join(map(str, a))))
def ago(days, hour=10): return Raw(f"(current_date - {int(days)} + time '{hour:02d}:{R.randint(0, 59):02d}') at time zone 'America/Vancouver'") if days >= 0 else Raw(f"(current_date + {int(-days)} + time '{hour:02d}:00') at time zone 'America/Vancouver'")
def day(n): return Raw(f"current_date {'+' if n >= 0 else '-'} {abs(int(n))}")

# --- people -----------------------------------------------------------------
people = []
def person(key, email, name, role, login=False, pid=None):
    people.append(dict(key=key, id=pid or uid("person", key), email=email, name=name, role=role, can_sign_in=login)); return people[-1]["id"]
P = {}
for i, (k, e, n, r) in enumerate([("student", "student", "Alex Morgan", "student"), ("advisor", "advisor", "Sam Patel", "advisor"), ("jordan", "assessor", "Jordan Rivera", "assessor"), ("kai", "writer", "Kai Thompson", "assessor"),
                                  ("manager", "manager", "Lee Chen", "manager"), ("director", "director", "Pat Okafor", "director"), ("admin", "glatif@tru.ca", "Ghazanfar Latif", "admin"), ("advisor2", "advisor2", "Maria Laurent", "advisor")], 1):
    # The admin was renamed on the server (2026-12-09), so the seed uses the same name and email.
    P[k] = person(k, e if "@" in e else f"{e}@demo.test", n, r, True, f"00000000-0000-4000-8000-00000000000{i}")
for k, n in [("adv3", "Devon Price"), ("adv4", "Amira Saleh")]: P[k] = person(k, f"{k}@staff.demo.test", n, "advisor")
for k, n in [("as3", "Morgan Ellis"), ("as4", "Tess Nakamura"), ("as5", "Rowan Achebe"), ("as6", "Linnea Strand"), ("as7", "Callan Mehta"), ("as8", "Odette Fournier")]: P[k] = person(k, f"{k}@staff.demo.test", n, "assessor")
NAME = {p["id"]: p["name"] for p in people}

ASSESSORS = {
    "jordan": (["Computing and web", "Business"], 8, "Mondays, Wednesdays and Fridays"), "kai": (["Computing and web", "Communication"], 8, "Tuesdays and Thursdays"),
    "as3": (["Business", "Hospitality"], 4, "Weekday mornings"), "as4": (["Health and care", "Education"], 4, "Mondays and Tuesdays"), "as5": (["Community and social services", "Education"], 3, "Thursdays"),
    "as6": (["Business", "Accounting"], 4, "Wednesdays and Thursdays"), "as7": (["Trades and safety", "Logistics"], 3, "Weekday afternoons"), "as8": (["Arts and events", "Communication"], 4, "Fridays"),
}
criteria = []
for i, (code, title, lo, up, *_ ) in enumerate(T.COMPETENCIES, 1): criteria.append(dict(id=uid("crit", code), code=code, kind="competency", course_id=None, position=i, title=title, lower_text=lo, upper_text=up))
courses = []
for k in cs.COURSES:
    kid = uid("course", k["code"])
    courses.append(dict(id=kid, code=k["code"], title=k["title"], credits=k["credits"], level=k["level"], description=k["description"], topics=k["topics"], assessments=k["assessments"], recommended=k["recommended"], source_url=k["source_url"]))
    for i, (code, title, desc) in enumerate(k["outcomes"], 1): criteria.append(dict(id=uid("crit", code), code=code, kind="outcome", course_id=kid, position=i, title=title, lower_text=desc if k["level"] == "lower" else "", upper_text=desc if k["level"] == "upper" else ""))
# The wider catalog (programs and their courses, from TRU's public pages, to be reviewed): supabase/seed/catalog.json.
CATALOG = json.load(open(os.path.join(HERE, "catalog.json"), encoding="utf8"))
have = {k["code"] for k in courses}; catalog_courses = []
for k in CATALOG["courses"]:
    if k["code"] in have: continue
    kid = uid("course", k["code"])
    catalog_courses.append(dict(id=kid, code=k["code"], title=k["title"], credits=k["credits"], level=k["level"], description=k["description"], topics=[], assessments=[], recommended=None, source_url=k["source_url"]))
    for i, o in enumerate(k["outcomes"], 1): criteria.append(dict(id=uid("crit", k["code"], i), code=f"{k['code']}-{i}", kind="outcome", course_id=kid, position=i, title=o[:200], lower_text=o if k["level"] == "lower" else "", upper_text=o if k["level"] == "upper" else ""))
CRIT = {c["code"]: c for c in criteria}
CASE_STUDY = {uid("course", k["code"]) for k in cs.COURSES}  # the seeded course-based cases use the case-study courses
COMP = [c for c in criteria if c["kind"] == "competency"]; OUTC = [c for c in criteria if c["kind"] == "outcome" and c["course_id"] in CASE_STUDY]
PROGRAMS = {"BGS": "Bachelor of General Studies", "BBA": "Bachelor of Business Administration", "BHS": "Bachelor of Health Science", "BTM": "Bachelor of Tourism Management", "BA": "Bachelor of Arts", "BCS": "Bachelor of Computing Science"}
CATALOG_PROGRAMS = [dict(code=x["code"], name=x["name"], source_url=x["source_url"] or None) for x in CATALOG["programs"]]
PROGRAM_COURSES = [dict(program_id=Raw(f"(select id from public.programs where code = '{x['code']}')"), course_id=uid("course", k)) for x in CATALOG["programs"] for k in x["courses"]]

# --- cases ------------------------------------------------------------------
ORDER = ["intake", "readiness", "onboarding", "portfolio", "feedback", "approval", "assessment", "interview", "report", "review", "decision", "credit", "closed"]
COUNTS = dict(intake=3, readiness=4, onboarding=3, portfolio=7, feedback=4, approval=3, assessment=4, interview=3, report=3, review=3, decision=3, credit=2, closed=10)
START = dict(intake=(1, 6), readiness=(6, 16), onboarding=(14, 24), portfolio=(24, 66), feedback=(28, 58), approval=(38, 62), assessment=(40, 68), interview=(46, 72), report=(50, 76), review=(54, 80), decision=(60, 82), credit=(66, 86), closed=(80, 91))
ADV = ["advisor", "advisor2", "adv3", "adv4"]; PAIRS = [("jordan", "kai"), ("kai", "jordan"), ("as3", "as6"), ("as4", "as5"), ("as6", "jordan"), ("kai", "as8"), ("as7", "as3"), ("as8", "as5")]
rows = {t: [] for t in "cases case_courses plan_courses questionnaire_responses documents feedback_rounds feedback_comments checklist_items messages extensions case_decisions case_assessors rating_sheets ratings interview_questions interview_notes interviews final_ratings case_awards reports concerns ai_runs case_events tasks prep_boards prep_comments".split()}
names = list(zip(T.FIRST, T.LAST)); R.shuffle(names)
CHECK = [("cover", "Cover letter: addressed, dated, states the credit request and the student number"), ("resume", "Resume: dated and in order, gaps explained, formal education split into applied and not applied"), ("complete", "Demonstration of Learning covers every learning outcome (or competency)"),
         ("learning", "Writing shows learning, not only experience"), ("evidence_count", "Evidence supports each outcome (usually 16 to 24 pieces, 30 at most, in up to 10 PDFs)"), ("evidence_why", "Every piece of evidence says what it is, the student's part, and why it is included"),
         ("reference", "At least one reference letter, verified by the advisor"), ("double", "Nothing already counted for credit is used again"), ("format", "Files are PDFs, clearly named, with pages in order")]
questions, qpos = [], 0
for code, _, _, _, lo, up in T.COMPETENCIES:
    for lv, qs in (("lower", lo), ("upper", up)):
        for b in qs: qpos += 1; questions.append(dict(position=qpos, criterion_code=code, level=lv, body=b))

def ev(c, kind, title, when, actor, audience="everyone", detail=None, hour=None):
    rows["case_events"].append(dict(case_id=c["id"], kind=kind, title=title, detail=detail, actor_id=actor, occurred_at=ago(when, hour or R.randint(9, 16)), audience=audience))
def task(c, who, kind, title, detail, status, due, ai=False):
    rows["tasks"].append(dict(case_id=c["id"], assignee_id=who, kind=kind, title=title, detail=detail, status=status, due_on=None if due is None else day(due), ai_assisted=ai))
def dec(c, kind, decision, reason, by, when): rows["case_decisions"].append(dict(case_id=c["id"], kind=kind, decision=decision, reason=reason, decided_by=by, created_at=ago(when)))
import random as _random
Q = _random.Random(24)  # its own, so adding sample runs doesn't reshuffle everything else
def ai(c, feature, audience, output, by, when, action="used"):
    roll = Q.random()
    action = None if roll < .06 else "dismissed" if roll < .17 else "edited" if roll < .3 else action
    rows["ai_runs"].append(dict(case_id=c["id"], feature=feature, audience=audience, model="sample data", status="done", input_masked="Sample entry for the demonstration. No AI service was called.", masked_count=Q.randint(3, 11), output=output, tokens_in=Q.randint(2500, 9000), tokens_out=Q.randint(350, 1200), cost=0, duration_ms=Q.randint(3200, 9800), created_by=by, created_at=ago(when), human_action=action, acted_at=ago(when) if action else None))
def flag(item, why, imp): return dict(item=item, why=why, importance=imp)

def documents(c, upto):
    cid, when = c["id"], c["t"]["portfolio"]
    locked = c["stage"] not in ("portfolio", "onboarding", "readiness", "intake")
    status = "final" if locked and c["i"] > ORDER.index("feedback") else "submitted" if locked else "draft"
    job, place, ppl, thing = c["job"]
    n, yr = c["student_name"], 2026
    def add(kind, title, content="", crit=None, no=None, desc=""):
        rows["documents"].append(dict(id=uid("doc", cid, kind, no or crit or ""), case_id=cid, kind=kind, title=title, content=content, criterion_id=CRIT[crit]["id"] if crit else None, evidence_no=no, description=desc,
            version=3 if status == "final" else 2 if locked else 1, status=status, locked=locked, created_by=c["student"], created_at=ago(max(when - R.randint(0, 6), 0)), updated_at=ago(max(when - R.randint(2, 18), 0))))
    add("resume", "Resume", f"# {n}\n\n## Formal education: credits applied\n- {yr - 3} to present. {PROGRAMS[c['program']]}, TRU Open Learning.\n\n## Employment\n- **{yr - 6} to present, full time.** I work as {job} at {place}.\n- **{yr - 9} to {yr - 6}, part time.** Assistant, {place}.\n\n## Volunteer\n- **{yr - 2} to present.** Riverside Sample Community Garden, four hours a month.\n")
    if upto < 2: return
    ask = " and ".join(x for x in [f"{c['lower']} lower-level" if c["lower"] else "", f"{c['upper']} upper-level" if c["upper"] else ""] if x)
    add("cover_letter", "Cover letter", f"Dear Assessors and PLAR Director,\n\nI am {n} ({c['t_id']}). I am asking for {ask} credits in my {PROGRAMS[c['program']]}. I have worked as {job} at {place} for six years, and this portfolio shows what I learned there and how I use it now.\n\nThank you for your time.\n\n{n}")
    crits = COMP if c["pathway"] == "competency" else OUTC
    have = crits if upto >= 4 else crits[: 2 if upto == 2 else 5]
    # Demonstration of Learning (since 2026-12-08): one file, a heading for each outcome or competency.
    sections = []
    for k in have:
        if k["kind"] == "competency": body = "\n\n".join(x.format(job=job, place=place, people=ppl, thing=thing).replace(". " + ppl, ". " + ppl) for x in T.PASSAGES[k["code"]])
        else: body = "\n\n".join(cs.RESPONSES[k["code"]].replace("Mapleframe Labs", place).replace("Mapleframe", place).replace("Riverdale Sample Food Bank", "Eastgate Sample Library").split("\n\n")[:2])
        sections.append((k, body[0].upper() + body[1:]))
    c["sections"] = [(CRIT[k["code"]]["id"], b) for k, b in sections]
    add("demonstration", "Demonstration of Learning", "\n\n".join(f"## {k['code'] + ' ' if k['kind'] == 'outcome' else ''}{k['title']}\n\n{b}" for k, b in sections), no="1")
    # Evidence: numbered pieces with a note each, in files of up to nine pieces.
    total = 18 if upto >= 4 else 6
    pieces = []
    for j in range(total):
        k = crits[j % len(crits)]; title = T.EVIDENCE[j % len(T.EVIDENCE)]
        pieces.append(f"## Evidence {j + 1}. {title}\n\n{title}, {yr - 1 - j % 3}. Supports {k['title'].lower()}: it shows how I use what I learned there.")
    for f in range(0, total, 9):
        add("evidence", f"Evidence {f + 1} to {min(f + 9, total)}", "\n\n".join(pieces[f:f + 9]), no=str(f // 9 + 1))
    if upto >= 4:
        add("reference", "Letter of reference", f"To the PLAR assessors,\n\nI have managed {n} at {place} for four years. They are careful, explain their thinking to {ppl}, and changed how our team checks its work.\n\nSample Manager, {place}", no="1")

def comments(c, rnd, kind, released):
    docs = [d for d in rows["documents"] if d["case_id"] == c["id"] and d["kind"] == "demonstration"]
    secs = c.get("sections", [])
    pool = [("develop", "What did you understand afterwards that you didn't before? That sentence could open this section."), ("develop", "I'd encourage you to add where you've used this since."), ("encourage", "Including what went wrong brings the learning forward. Keep this."),
            ("missing", "Which piece of evidence supports this? Please mention it by number here."), ("develop", "What options did you set aside, and why?"), ("encourage", "The change from the first version to the second shows your thinking clearly.")]
    if not docs: return
    d = docs[0]
    # One comment for each of the first few sections of the Demonstration of Learning.
    for j, (crit_id, body) in enumerate(secs[: (4 if kind == "detailed" else 2)]):
        k, b = pool[(j + c["n"]) % len(pool)]; sentence = body.split(". ")[min(1, len(body.split(". ")) - 1)].strip()[:140]
        rows["feedback_comments"].append(dict(id=uid("cm", rnd, j), round_id=rnd, case_id=c["id"], document_id=d["id"], criterion_id=crit_id, quote=sentence, body=b, kind=k, source=["advisor", "ai", "library"][j % 3], state="kept", resolved=released and j % 2 == 0, created_by=c["advisor"], created_at=ago(c["t"]["feedback"])))

def build(stage, n, opts=None):
    o = opts or {}
    lo, hi = START[stage]; age = o.get("age", R.randint(lo, hi))
    i = ORDER.index(stage)
    if "student" in o: sid, sname = P["student"], "Alex Morgan"
    else:
        f, l = names.pop(); sname = f"{f} {l}".replace("OConnor", "O'Connor"); sid = person(f"s{n}", f"{f}.{l}@students.demo.test".lower(), sname, "student")
    pathway = o.get("pathway", "competency"); program = "BCS" if pathway == "course" else R.choice(["BGS", "BGS", "BBA", "BHS", "BTM", "BA"])
    lower, upper = (3, 3) if pathway == "course" else R.choice([(15, 0), (0, 15), (12, 6), (9, 9), (6, 12), (0, 30), (21, 0)])
    adv = None if o.get("unassigned") else P[o.get("advisor", ADV[n % 4] if n % 5 else "advisor")]
    c = dict(id=uid("case", n), n=n, i=i, stage=stage, student=sid, student_name=sname, advisor=adv, program=program, pathway=pathway, lower=lower, upper=upper, t_id=cs.STUDENT["t_id"] if "student" in o else f"T00{700000 + n * 137}", age=age,
             job=T.JOBS[n % len(T.JOBS)] if pathway == "competency" else ("a web designer", "Brightline Sample Studio", "clients", "a booking site"))
    # When each stage began (days ago), spread between the start and today.
    weights = dict(intake=2, readiness=4, onboarding=4, portfolio=18, feedback=8, approval=4, assessment=8, interview=7, report=5, review=3, decision=3, credit=3, closed=1)
    w = [weights[s] for s in ORDER[: i + 1]]; tot = sum(w); acc = 0; c["t"] = {}
    end = o.get("end", 0)
    for s, x in zip(ORDER, w): c["t"][s] = max(int(round(end + (age - end) * (1 - acc / tot))), 0); acc += x
    t = c["t"]; at = lambda s: i >= ORDER.index(s)
    reason = o.get("closed", "completed") if stage == "closed" else None
    early = reason in ("no_room", "withdrawn")
    if early: at = lambda s, lim=("intake" if reason == "no_room" else "readiness"): ORDER.index(s) <= ORDER.index(lim) or s == "closed"
    done = lambda s: at(s) and stage != s and not (early and s != "intake")
    room_l, room_u = (max(lower, 3) + R.choice([0, 3, 6]), max(upper, 3) + R.choice([0, 3])) if pathway == "competency" else (3, 3)
    sub = {"approved": o.get("approved", False)}
    recommended = done("readiness") or o.get("recommended") or (early and reason == "withdrawn")
    rows["cases"].append(dict(id=c["id"], reference=o.get("ref") or f"PLAR-2026-{n:03d}", student_id=sid, advisor_id=adv, program_id=Raw(f"(select id from public.programs where code = '{program}')"), credit_level=Raw(f"'{'upper' if upper else 'lower'}'::public.credit_level"),
        pathway=pathway, stage=Raw(f"'{stage}'::public.case_stage"), started_on=day(-age), due_on=day(168 - t["portfolio"] + (126 if o.get("extended") else 0)) if at("portfolio") and not early else None, sections_total=5, t_id=c["t_id"],
        room_lower=room_l if done("intake") and reason != "no_room" else None, room_upper=room_u if done("intake") and reason != "no_room" else None, requested_lower=lower, requested_upper=upper,
        recommendation=(o.get("rec", "proceed") if recommended else None), recommendation_note="Your questionnaire and resume show learning you can speak to. I'd suggest starting with two parts and sending them early." if recommended else None, student_choice="decline" if reason == "withdrawn" else "proceed" if done("readiness") and not early else None,
        fee_paid_at=ago(t.get("portfolio", 0) + 2) if at("portfolio") and not early else ago(3) if o.get("fee") else None, registered_at=ago(t.get("portfolio", 0) + 1) if at("portfolio") and not early else None, statement_signed_at=ago(t.get("portfolio", 0) + 1) if at("portfolio") and not early else ago(2) if o.get("signed") else None, statement_name=sname if (at("portfolio") and not early) or o.get("signed") else None,
        submitted_at=ago(t["approval"] + 3) if at("approval") and not early else ago(2) if o.get("final") else None, approved_at=ago(t["assessment"] + 1) if at("assessment") and not early else ago(1) if sub["approved"] else None, released_at=ago(t["credit"]) if at("credit") and not early else None,
        credit_requested_at=ago(max(t["credit"] - 1, 0)) if (stage == "closed" and not early) or o.get("requested") else None, credit_recorded_at=ago(t["closed"]) if stage == "closed" and not early else None, closed_at=ago(t["closed"]) if stage == "closed" else None, closed_reason=reason))
    if pathway == "course":
        for k in courses: rows["case_courses"].append(dict(case_id=c["id"], course_id=k["id"]))
        plan = [(a, b, 3, l, ar, s, nt) for a, b, l, ar, s, nt in cs.PLAN]
    else:
        plan = [("ENGL 1101", "Introduction to University Writing", 3, "lower", "Required", "completed", ""), ("STAT 1201", "Probability and Statistics", 3, "lower", "Required", "completed", ""), ("PSYC 1111", "Introduction to Psychology 1", 3, "lower", "Elective", "transfer", "Transferred"),
                ("CMNS 1291", "Introduction to Professional Writing", 3, "lower", "Required", "in_progress", ""), ("APST 1XXX", "Lower-level elective room", room_l, "lower", "Elective", "remaining", "Open to PLAR"), ("APST 3XXX", "Upper-level elective room", room_u, "upper", "Elective", "remaining", "Open to PLAR"), ("CAPSTONE", "Capstone course", 3, "upper", "Required", "remaining", "")]
        if reason == "no_room": plan = [(a, b, x, l, ar, "completed" if "APST" in a else s, "" if "APST" in a else nt) for a, b, x, l, ar, s, nt in plan]
    for j, (a, b, cr, l, ar, s, nt) in enumerate(plan): rows["plan_courses"].append(dict(case_id=c["id"], position=j, code=a, title=b, credits=cr, level=Raw(f"'{l}'::public.credit_level"), area=ar, status=s, note=nt))
    # -- history -------------------------------------------------------------
    ev(c, "intake", "PLAR request opened", age, sid)
    if "student" in o: task(c, sid, "general", "Read how PLAR works", "Your advisor is checking that your program has room", "todo", 7)
    if not adv: return c
    if stage == "intake": task(c, adv, "credit_room", f"{sname} · Check credit room", "Compare the Program Plan with the request", "ready", 4, True); return c
    dec(c, "credit_room", "no_room" if reason == "no_room" else "room", "Every elective credit is already used." if reason == "no_room" else "Elective room confirmed against the Program Plan." if pathway == "competency" else "Both courses are required and not yet taken.", adv, t["readiness"])
    ev(c, "intake", "There is no room for PLAR credit in your program right now" if reason == "no_room" else "Your program has room for PLAR credit", t["readiness"], adv)
    ai(c, "credit_room", "advising", dict(verdict="no_room" if reason == "no_room" else "room", room_lower=0 if reason == "no_room" else room_l, room_upper=0 if reason == "no_room" else room_u, summary="The plan's elective room is already used." if reason == "no_room" else "The plan has open room at the level requested.",
        courses=[dict(code=k["code"], fit="fits", reason="Required and not yet taken.") for k in courses] if pathway == "course" else [], missing=[] if n % 3 else [flag("Transfer credit letter", "One transfer course has no letter on file.", "medium")], concerns=[], questions=[]), adv, t["readiness"])
    if reason == "no_room": return c
    q_in = done("readiness") or early or o.get("sent")
    if q_in:
        strong = R.uniform(.55, .95); answers = {str(x["position"]): (R.random() < (strong + .08 if x["level"] == "lower" else strong - .12)) for x in questions}
        rows["questionnaire_responses"].append(dict(case_id=c["id"], answers=answers, submitted_at=ago(max(t["readiness"] - 2, 1))))
        ev(c, "readiness", "Readiness questionnaire and resume sent", max(t["readiness"] - 2, 1), sid)
    if stage == "readiness" or early:
        if q_in: documents(c, 1) if "portfolio" in t or c["t"].setdefault("portfolio", max(t["readiness"] - 3, 1)) else None
    if recommended:
        when = max(t["readiness"] - 3, 1); dec(c, "recommendation", o.get("rec", "proceed"), "Readiness answers and resume support it.", adv, when); ev(c, "readiness", "Your advisor sent a recommendation", when, adv)
        ai(c, "recommendation", "advising", dict(suggestion=o.get("rec", "proceed"), confidence="medium", summary="Strong lower-level answers and a resume with clear responsibility. Upper-level answers are mixed.", strengths=["Six years in one role with growing responsibility", "Trained other people"], gaps=[flag("Numeracy at upper level", "Two of three answers were no.", "medium")], draft_note="Your questionnaire and resume show learning you can speak to."), adv, when, "edited")
    if early: ev(c, "readiness", "Chose not to go ahead for now", t["closed"], sid); dec(c, "student_choice", "decline", None, sid, t["closed"]); return c
    if stage == "readiness":
        if not q_in: task(c, sid, "questionnaire", "Take the readiness questionnaire and add your resume", "48 yes or no questions", "ready", 9)
        elif not recommended: task(c, adv, "recommend", f"{sname} · Recommend whether to go ahead", "Questionnaire and resume are in", "ready", 3, True)
        else: task(c, sid, "choose", "Read your advisor's recommendation and choose", "The choice is yours", "ready", 10)
        return c
    dec(c, "student_choice", "proceed", None, sid, t["onboarding"]); ev(c, "onboarding", "Chose to go ahead", t["onboarding"], sid)
    if stage == "onboarding":
        c["t"]["portfolio"] = t["onboarding"]; documents(c, 1)
        if o.get("fee"): ev(c, "onboarding", "Fee received", 3, adv)
        if not o.get("signed"): task(c, sid, "statement", "Sign the Statement of Authenticity", "Also pay the PLAR fee with TRU", "ready", 8)
        task(c, adv, "onboarding", f"{sname} · Send payment details and register", "Mark the fee and registration when done", "ready", 2); return c
    ev(c, "onboarding", "Fee received", t["portfolio"] + 2, adv); ev(c, "onboarding", "Registered with Records", t["portfolio"] + 1, adv); ev(c, "onboarding", "Statement of Authenticity signed", t["portfolio"] + 1, sid); ev(c, "portfolio", "Portfolio opened", t["portfolio"], adv, detail="24 weeks to build it")
    progress = o.get("progress", 4 if at("feedback") else 2)
    documents(c, progress)
    for key, label in CHECK:
        ok = at("approval"); rows["checklist_items"].append(dict(case_id=c["id"], key=key, label=label, position=[x[0] for x in CHECK].index(key) + 1, state="ok" if ok else "open", note="Verified with the referee by phone." if ok and key == "reference" else None, checked_by=adv if ok else None, checked_at=ago(t["approval"] + 1) if ok else None))
    for j, (who, body) in enumerate([(sid, "Hi, is it all right to send two parts first and the rest later?"), (adv, "Yes, please do. Two parts early gives us time to talk about them."), (sid, "Thank you, that helps.")][: 1 + n % 3]): rows["messages"].append(dict(case_id=c["id"], sender_id=who, body=body, created_at=ago(max(t["portfolio"] - 2, 0), 10 + j)))
    if o.get("extension"):
        st = o["extension"]; rows["extensions"].append(dict(case_id=c["id"], weeks=18, reason="I've taken on extra shifts until January and want to finish the evidence properly.", status=st, requested_at=ago(6), decided_by=adv if st == "approved" else None, decided_at=ago(4) if st == "approved" else None))
        ev(c, "portfolio", "Asked for an extension", 6, sid, detail="18 weeks")
        if st == "requested": task(c, adv, "extension", f"{sname} · Extension request", "18 weeks", "ready", 2)
    rounds = o.get("rounds", 2 if at("approval") else 0)
    for j in range(rounds):
        kind = ["detailed", "second"][j]; rid = uid("round", n, kind); last = t["approval"] + 4 if at("approval") else min(t["feedback"], 6) + 1 if stage == "feedback" else 1; when = max(int(last + (t["portfolio"] - last) * (.55 - .5 * j)), last)
        rows["feedback_rounds"].append(dict(id=rid, case_id=c["id"], kind=kind, status="released", student_note=None, summary="Thank you for sharing this. Your examples are clear. I'd encourage you to spend more of each section on what you learned, and to mention evidence by number as you go.", requested_at=ago(min(when + 3, max(t["portfolio"], when))), released_at=ago(when), released_by=adv))
        c["t"].setdefault("feedback", when); keep = c["t"]["feedback"]; c["t"]["feedback"] = when; comments(c, rid, kind, True); c["t"]["feedback"] = keep
        ev(c, "feedback", "Sent for the first, detailed feedback" if j == 0 else "Sent for the second feedback round", min(when + 3, max(t["portfolio"], when)), sid); ev(c, "feedback", "Detailed feedback is ready" if j == 0 else "Second feedback is ready", when, adv)
        if n % 3: ai(c, "feedback", "advising", dict(summary_draft="Your examples are clear. Spend more of each section on what you learned.", comments=[dict(criterion_code="", quote="", body="I'd encourage you to say what changed in how you work afterwards.", kind="develop")], missing=[flag("Evidence without a reason", "Two pieces don't say why they are included.", "medium")]), adv, when)
    if stage == "portfolio": task(c, sid, "revise" if rounds else "build", "Read your feedback and revise" if rounds else "Start building your portfolio", "Your sections are open for changes" if rounds else "Send one or two parts early for feedback", "ready" if rounds else "todo", 14); return c
    if stage == "feedback":
        kind = o["kind"]; rid = uid("round", n, kind)
        rows["feedback_rounds"].append(dict(id=rid, case_id=c["id"], kind=kind, status="requested", student_note="I'm least sure about the second part." if kind == "detailed" else None, summary="", requested_at=ago(min(t["feedback"], 6)), released_at=None, released_by=None))
        ev(c, "feedback", {"detailed": "Sent for the first, detailed feedback", "second": "Sent for the second feedback round", "final": "Final portfolio submitted"}[kind], min(t["feedback"], 6), sid)
        task(c, adv, "feedback", f"{sname} · " + {"detailed": "Detailed feedback", "second": "Second feedback round", "final": "Final check"}[kind], "Work through the checklist, then send for approval" if kind == "final" else "Read the portfolio and release your comments", "review", 4, True); return c
    rows["feedback_rounds"].append(dict(id=uid("round", n, "final"), case_id=c["id"], kind="final", status="released", student_note=None, summary="Ready for assessment.", requested_at=ago(t["approval"] + 3), released_at=ago(t["approval"]), released_by=adv))
    ev(c, "feedback", "Final portfolio submitted", t["approval"] + 3, sid); ev(c, "approval", "Sent for approval", t["approval"], adv); ev(c, "approval", "Advisor's note for approval", t["approval"], adv, "staff", "Checklist complete. Reference verified by phone.")
    if stage == "approval":
        if sub["approved"]: dec(c, "approval", "approved", "Complete and well organised.", P["manager"], 1); ev(c, "approval", "Approved for assessment", 1, P["manager"]); task(c, P["manager"], "assign", f"{sname} · Choose two assessors", "Approved and ready", 3 and "ready", 3, True)
        else: task(c, P["manager"], "approve", f"{sname} · Approve for assessment", "Advisor checklist complete", "ready", 2, True)
        return c
    dec(c, "approval", "approved", "Complete and well organised.", P["manager"], t["assessment"] + 1); ev(c, "approval", "Approved for assessment", t["assessment"] + 1, P["manager"])
    ai(c, "approval", "office", dict(ready="ready", summary="The checklist is complete and each part has evidence.", flags=[] if n % 2 else [flag("One photo used as evidence", "Photos show an event more than learning.", "low")], assessors=[]), P["manager"], t["assessment"] + 1)
    chair, writer = o.get("pair") or PAIRS[n % len(PAIRS)]; ch, wr = P[chair], P[writer]
    rows["case_assessors"] += [dict(case_id=c["id"], assessor_id=ch, role=Raw("'chair'::public.assessor_role"), assigned_at=ago(t["assessment"])), dict(case_id=c["id"], assessor_id=wr, role=Raw("'writer'::public.assessor_role"), assigned_at=ago(t["assessment"]))]
    dec(c, "assignment", "assigned", "Matched by subject and availability.", P["manager"], t["assessment"]); ev(c, "assessment", "Two assessors chosen", t["assessment"], P["manager"])
    crits = COMP if pathway == "competency" else OUTC
    strength = o.get("strength", R.choice([.95, .85, .8, .7, .55])); base = {}
    for who, submitted in ((ch, o.get("chair_done", True) or at("interview")), (wr, o.get("writer_done", True) or at("interview"))):
        est = (round(lower * strength), round(upper * strength))
        rows["rating_sheets"].append(dict(case_id=c["id"], assessor_id=who, overall_note="Thoughtful throughout. Strongest where the writing explains a change of approach." if submitted else "", estimate_lower=est[0] if submitted else None, estimate_upper=est[1] if submitted else None, submitted_at=ago(max(t["assessment"] - R.randint(3, 6), 0)) if submitted else None, ready_at=ago(max(t["interview"], 0)) if at("interview") else None))
        for k in crits if submitted else crits[:3]:
            x = R.random(); v = "O" if x < strength * .28 else "S" if x < strength else "I"; base.setdefault(k["code"], []).append(v)
            is_low = k["kind"] == "competency" and lower > 0 or bool(k["lower_text"]) and k["kind"] == "outcome"; is_up = k["kind"] == "competency" and upper > 0 or bool(k["upper_text"]) and k["kind"] == "outcome"
            rows["ratings"].append(dict(case_id=c["id"], assessor_id=who, criterion_id=k["id"], value_lower=v if is_low else None, value_upper=v if is_up and not (is_low and x > .75) else ("I" if is_up else None), note={"O": "Clear principle, used in a second setting.", "S": "Learning is shown with a specific example.", "I": "Mostly describes the task. Ask for the learning in the interview."}[v]))
    if at("interview") or (o.get("chair_done", True) and o.get("writer_done", True)):
        ev(c, "assessment", "Both assessors have submitted", max(t["assessment"] - 6, 0), wr, "staff")
        for k in crits[:8]:
            for who in (ch, wr): rows["interview_questions"].append(dict(case_id=c["id"], criterion_id=k["id"], author_id=who, body=f"Thinking about {k['title'].lower()}, " + ("what would you do differently now, and why?" if who == ch else "can you tell us about a time your first approach didn't work?"), source="assessor" if who == ch else "bank", chosen=at("interview"), slot=("chair" if who == ch else "writer") if at("interview") else None))
    if at("interview") and n % 2 == 0:
        ai(c, "evidence_map", "panel", dict(criteria=[], notes=["Two passages describe the task without saying what was learned."]), wr, t["assessment"] - 2)
        ai(c, "questions", "panel", dict(questions=[dict(criterion_code=crits[0]["code"], body="Can you tell us about a time this approach didn't work?", why="The portfolio only shows it working.")]), ch, max(t["interview"] + 1, 0))
    if stage == "assessment":
        for who, d, r in ((ch, o.get("chair_done", True), "Chair"), (wr, o.get("writer_done", True), "Writer")):
            if not d: task(c, who, "rate", f"{sname} · Rate the portfolio", f"{r} · private until you both submit", "ready", 6)
        if o.get("chair_done", True) and o.get("writer_done", True):
            for who in (ch, wr): task(c, who, "prepare", f"{sname} · Agree and lock the interview questions", "The question board is open: you can both see each other's ratings now", "ready", 4, True)
            rows["prep_boards"].append(dict(case_id=c["id"], due_on=day(4)))
        return c
    ev(c, "interview", "Ready for your interview", t["interview"], ch)
    booked = o.get("booked", True)
    when = -o["in_days"] if "in_days" in o else (t["report"] if at("report") else -3)
    if booked:
        rows["interviews"].append(dict(case_id=c["id"], scheduled_at=ago(when, 10) if when >= 0 else ago(when, 10), duration_minutes=90, mode=Raw("'built_in'::public.interview_mode" if n % 4 else "'zoom'::public.interview_mode"), status="completed" if at("report") else "scheduled", identity_status="confirmed" if at("report") else "pending", identity_method="Identity check reviewed" if at("report") else None, identity_by=adv if at("report") else None, identity_at=ago(when) if at("report") else None, booked_by=adv))
        ev(c, "interview", "Interview booked", max(t["interview"] - 1, 0), adv)
    if stage == "interview":
        if not booked: task(c, adv, "book", f"{sname} · Book the interview", "Student, two assessors and you", "ready", 3)
        else:
            task(c, sid, "attend", "Your interview", "Built-in room", "todo", -when); task(c, adv, "identity", f"{sname} · Confirm identity and connect the call", "Before the interview", "todo", -when)
            for who in (ch, wr): task(c, who, "interview", f"{sname} · Interview", "Questions are ready", "todo", -when)
        return c
    ev(c, "interview", "Identity confirmed", t["report"], adv, "staff"); ev(c, "interview", "Interview completed", t["report"], ch)
    for who in (ch, wr):
        for k in crits[:8]: rows["interview_notes"].append(dict(case_id=c["id"], assessor_id=who, criterion_id=k["id"], body="Gave a second example without prompting and explained the change." if R.random() < strength else "Needed prompting; spoke more about the task."))
    final, rank = {}, "ISO"
    for k in crits:
        vs = base.get(k["code"], ["S"]); v = min(vs, key=rank.index) if strength < .9 and Q.random() < .75 else max(vs, key=rank.index); v = "S" if v == "I" and R.random() < .25 else v; final[k["code"]] = v
        is_low = k["kind"] == "competency" and lower > 0 or bool(k["lower_text"]) and k["kind"] == "outcome"; is_up = k["kind"] == "competency" and upper > 0 or bool(k["upper_text"]) and k["kind"] == "outcome"
        draft = stage == "report" and not o.get("drafted")
        if not draft: rows["final_ratings"].append(dict(case_id=c["id"], criterion_id=k["id"], value_lower=v if is_low else None, value_upper=v if is_up else None, reason="Both assessors agreed after the interview." if len(set(vs)) == 1 else "Raised after the interview added a second example."))
    met = sum(v in "SO" for v in final.values())
    if pathway == "competency":
        pct = 1.0 if met >= 7 else .75 if met >= 5 else .45 if met >= 3 else .2 if met else 0
        rl, ru = int(round(lower * pct / 3)) * 3, int(round(upper * pct / 3)) * 3; rc = []
    else: rc = [k["code"] for k in courses if sum(final[x["code"]] in "SO" for x in OUTC if x["course_id"] == k["id"]) >= .75 * sum(x["course_id"] == k["id"] for x in OUTC)]; rl, ru = 3 * ("COMP 2681" in rc), 3 * ("COMP 3541" in rc)
    fl, fu, freason = rl, ru, "I agree with the assessors' recommendation."
    if o.get("cut"):
        fl, fu = (max(rl - 3, 0), ru) if rl else (rl, max(ru - 3, 0)); freason = "One area rests on a single example, so I have awarded three credits less. Discussed with both assessors."
    c.update(rl=rl, ru=ru, met=met)
    why = f"{met} of {len(crits)} rated satisfactory or outstanding. The recommendation reflects how well the learning transfers."
    drafted = stage != "report" or o.get("drafted")
    if stage == "decision" and o.get("mismatch"): why = "Met every criterion at a high level." # planted: report and award disagree
    rows["case_awards"].append(dict(case_id=c["id"], recommended_lower=rl if drafted else None, recommended_upper=ru if drafted else None, recommended_courses=rc if drafted else [], recommended_reason=why if drafted else "", recommended_at=ago(max(t["report"] - 1, 0)) if drafted else None,
        final_lower=fl if at("credit") or o.get("decided") else None, final_upper=fu if at("credit") or o.get("decided") else None, final_courses=rc if at("credit") or o.get("decided") else [], final_reason=freason if at("credit") or o.get("decided") else "", decided_by=P["director"] if at("credit") or o.get("decided") else None, decided_at=ago(t["credit"] + 1 if at("credit") else 1) if at("credit") or o.get("decided") else None))
    strong = [CRIT[k]["title"] for k, v in final.items() if v == "O"][:3] or [CRIT[k]["title"] for k, v in final.items() if v == "S"][:2]; weak = [CRIT[k]["title"] for k, v in final.items() if v == "I"][:3]
    sections = dict(summary=f"Thank you for sharing your portfolio and for a thoughtful conversation. The assessors met a learner who reflects on work and uses that reflection. {met} of {len(crits)} areas were rated satisfactory or outstanding.", strengths=f"The portfolio and interview showed particular depth in {', '.join(s.lower() for s in strong)}. Examples moved from what happened to what was understood and where it has been used since.",
        developing="In a few places the writing described the task more than the learning, and the interview filled much of that gap.", inconclusive=f"The assessment did not substantiate {', '.join(s.lower() for s in weak)}." if weak else "None.", courses="A course with a research or statistics focus would build on these strengths." if pathway == "competency" else "The remaining computing courses will build on this work.")
    rstat = "endorsed" if at("decision") else "submitted" if stage == "review" else o.get("rstatus", "drafting")
    rows["reports"].append(dict(case_id=c["id"], status=rstat, sections=sections if drafted else {}, chair_note=None, office_note="Complete and consistent." if at("decision") else None, submitted_at=ago(t["review"]) if at("review") else None, logged_at=ago(max(t["review"] - 1, 0)) if at("decision") or o.get("logged") else None, logged_by=adv if at("decision") or o.get("logged") else None, endorsed_at=ago(t["decision"]) if at("decision") else None, endorsed_by=P["manager"] if at("decision") else None))
    if stage == "report":
        if rstat == "chair_review": task(c, ch, "chair", f"{sname} · Review the report", "The writer's draft is ready", "review", 1)
        else:
            for who, r in ((wr, "Agree ratings and write the report"), (ch, "Agree the final ratings")): task(c, who, "report", f"{sname} · {r}", "Due within a week of the interview", "ready", 4, True)
        return c
    ev(c, "review", "Assessment report submitted", t["review"], ch, "staff"); ev(c, "review", "Assessment finished. Your result is being reviewed", t["review"], ch)
    if stage == "review":
        if o.get("logged"): ev(c, "review", "Report logged", 1, adv, "staff"); task(c, P["manager"], "review_report", f"{sname} · Review the report", "Complete, and does the award match the story?", "ready", 2, True)
        else: task(c, adv, "log", f"{sname} · Log the report", "Check it opened and is complete", "ready", 1)
        return c
    ev(c, "review", "Report logged", max(t["review"] - 1, 0), adv, "staff"); dec(c, "report_review", "endorsed", "Complete and consistent.", P["manager"], t["decision"]); ev(c, "decision", "Report endorsed", t["decision"], P["manager"], "staff")
    ai(c, "report_check", "office", dict(consistent="yes", summary="The ratings, the story and the recommended credit agree.", flags=[], tone=[]), P["manager"], t["decision"])
    if n % 2 == 0: ai(c, "report_draft", "panel", sections, wr, t["report"])
    if at("credit"): ai(c, "decision", "office", dict(summary="The report, the ratings and the recommended credit agree. The weakest area is named in the report. Nothing is open on this case.", supports=["The ratings after the interview are supported by examples in the report"], against=["One area was not substantiated"], flags=[], questions=[]), P["director"], t["credit"] + 1)
    if stage == "decision":
        if o.get("decided"): dec(c, "final", f"{rl} lower, {ru} upper", "I agree with the assessors' recommendation.", P["director"], 1); ev(c, "decision", "Final decision recorded", 1, P["director"], "office"); [task(c, P[x], "release", f"{sname} · Release the result", "Decided", "ready", 1) for x in ("director", "manager")]
        else: task(c, P["director"], "decide", f"{sname} · Final credit decision", "Report endorsed", "review", 3, True)
        return c
    dec(c, "final", f"{fl} lower, {fu} upper", freason, P["director"], t["credit"] + 1); ev(c, "decision", "Final decision recorded", t["credit"] + 1, P["director"], "office")
    dec(c, "release", "released", None, P["director"], t["credit"]); ev(c, "credit", "Your result is ready", t["credit"], P["director"])
    if stage == "credit":
        if o.get("requested"): ev(c, "credit", "Credit request sent to Records", 1, adv)
        task(c, sid, "result", "Read your result", "Your report and credit award", "ready", None); task(c, adv, "credit", f"{sname} · Ask Records to enter the credit", "The request is prepared for you", "ready", 2); return c
    ev(c, "credit", "Credit request sent to Records", max(t["credit"] - 1, 0), adv); ev(c, "credit", "Credit recorded on your transcript", t["closed"], adv)
    return c

OPTS = {
    "intake": [dict(student=1, pathway="course", advisor="advisor", age=1, ref="PLAR-2026-101"), dict(unassigned=1), dict(advisor="advisor2")],
    "readiness": [dict(advisor="advisor", sent=1), dict(advisor="advisor2"), dict(sent=1, advisor="adv3"), dict(sent=1, recommended=1, rec="strengthen", advisor="advisor2")],
    "onboarding": [dict(advisor="advisor", fee=1), dict(advisor="advisor2", signed=1), dict(advisor="adv4")],
    "portfolio": [dict(advisor="advisor", progress=2), dict(advisor="advisor2", progress=3, rounds=1, extension="requested"), dict(progress=4, rounds=1, advisor="advisor"), dict(progress=2, advisor="adv3"), dict(progress=3, rounds=1, advisor="adv4"), dict(progress=2, extension="approved", extended=1, advisor="advisor2"), dict(progress=4, rounds=2, advisor="advisor")],
    "feedback": [dict(kind="detailed", advisor="advisor"), dict(kind="second", rounds=1, advisor="advisor2"), dict(kind="final", rounds=2, final=1, advisor="advisor"), dict(kind="detailed", pathway="course", advisor="adv3")],
    "approval": [dict(advisor="advisor"), dict(advisor="advisor2"), dict(approved=True, advisor="adv3")],
    "assessment": [dict(pair=("jordan", "kai"), chair_done=False, writer_done=True), dict(pair=("kai", "jordan"), chair_done=True, writer_done=True), dict(chair_done=False, writer_done=False, pair=("jordan", "as6")), dict(pair=("as4", "as5"), chair_done=True, writer_done=False)],
    "interview": [dict(pair=("jordan", "kai"), in_days=2, advisor="advisor"), dict(pair=("as3", "as6"), booked=False, advisor="advisor2"), dict(pair=("kai", "as8"), in_days=5, advisor="advisor")],
    "report": [dict(pair=("jordan", "kai"), rstatus="drafting"), dict(pair=("jordan", "as6"), drafted=1, rstatus="chair_review"), dict(pair=("as8", "kai"), pathway="course", rstatus="drafting")],
    "review": [dict(advisor="advisor"), dict(logged=1, advisor="advisor2"), dict(logged=1, advisor="adv4")],
    "decision": [dict(advisor="advisor"), dict(mismatch=1, advisor="advisor2"), dict(decided=1, advisor="adv3")],
    "credit": [dict(advisor="advisor"), dict(requested=1, advisor="advisor2")],
    "closed": [dict(pathway="course", pair=("jordan", "kai"), advisor="advisor", end=3, strength=.9), dict(end=8, strength=.62), dict(end=13, strength=.95), dict(end=17, strength=.5, cut=1), dict(end=22, strength=.85), dict(end=27, strength=.7), dict(end=34, strength=.8, cut=1), dict(end=6, strength=.6, appeal=1), dict(closed="no_room", age=40, end=36), dict(closed="withdrawn", age=52, end=41)],
}
allc, n = [], 0
for s in ORDER:
    for o in OPTS[s]: n += 1; allc.append((build(s, n, o), o))
by = lambda s: [c for c, _ in allc if c["stage"] == s]
def concern(c, kind, detail, who, when, status="open", res=None): rows["concerns"].append(dict(case_id=c["id"], kind=kind, detail=detail, status=status, resolution=res, raised_by=who, created_at=ago(when), resolved_at=ago(when - 2) if status == "resolved" else None))
concern(by("assessment")[1], "integrity", "Two paragraphs read very differently from the rest. I'd like to ask about them in the interview.", P["kai"], 3)
concern(by("report")[0], "disagreement", "We see Numeracy differently and haven't agreed after talking it through.", P["jordan"], 2, "in_review")
concern(by("interview")[1], "access", "The student asked for an audio-only interview and extra time.", by("interview")[1]["advisor"], 4, "resolved", "Audio only, with 30 extra minutes. Assessors told.")
ap = [c for c, o in allc if o.get("appeal")][0]
concern(ap, "appeal", "I'd like the Teamwork rating looked at again. I think the interview answer about the festival wasn't considered.", ap["student"], 1)
ev(ap, "concern", "Appeal received", 1, ap["student"])
for c in (by("assessment")[1], ap): task(c, P["director"], "concern", f"{c['student_name']} · " + ("Appeal" if c is ap else "Concern"), "Needs your review", "review", 3)

# --- write ------------------------------------------------------------------
out.append("""-- Demo data. SYNTHETIC ONLY: every person, case, note and figure is made up. Generated by supabase/seed/build_seed.py: don't edit by hand.
-- It clears the previous demo data first, so it's safe to rerun. People an admin added who aren't @demo.test stay.
-- Never load this into a project that holds real student information. Demo sign-ins: harness/DEMO-ACCOUNTS.md.
set session_replication_role = origin;
delete from public.cases;
delete from public.case_snapshots where built_in; -- the starting point is made again below; snapshots an admin saved stay
delete from public.plar_requests; -- requests point at programs
delete from public.programs;
delete from auth.users where email like '%demo.test' or id = '00000000-0000-4000-8000-000000000007'; -- every demo account, and the demo admin (glatif@tru.ca)
delete from public.standard_comments;
delete from public.questionnaire_questions;
delete from public.criteria;
delete from public.courses;

create or replace function pg_temp.demo_user(p_id uuid, p_email text, p_name text, p_password text)
returns uuid language plpgsql as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, case when p_password is null then '' else extensions.crypt(p_password, extensions.gen_salt('bf')) end,
          now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
  return p_id;
end;
$$;
create temp table demo_people (key text primary key, id uuid, email text, name text, role public.app_role, can_sign_in boolean);""")
for p in people: p["role"] = Raw(f"'{p['role']}'::public.app_role")
insert("demo_people", people)
out.append("select pg_temp.demo_user(id, email, name, case when can_sign_in then 'demo1234' end) from demo_people;\ninsert into public.role_assignments (user_id, role) select id, role from demo_people;")
insert("public.programs", CATALOG_PROGRAMS)
insert("public.courses", [dict(x, level=Raw(f"'{x['level']}'::public.credit_level")) for x in courses + catalog_courses])
insert("public.criteria", criteria)
insert("public.program_courses", PROGRAM_COURSES)
# Which advisor looks after each program (Admin → Programs and advisors). Sam has Computing Science, for the case study.
ALLOC = {"advisor": ["BCS", "BTECH", "BSC", "BTL"], "advisor2": ["BBA", "BREM", "BTM", "BGS"], "adv3": ["BA", "BAENGL", "BAHIST", "BAPSY"], "adv4": ["BACRIM", "BASOC", "BHS"]}
CODES = {x["code"] for x in CATALOG_PROGRAMS}
insert("public.program_advisors", [dict(program_id=Raw(f"(select id from public.programs where code = {q(code)})"), advisor_id=P[k]) for k, codes in ALLOC.items() for code in codes if code in CODES])
# Two requests from the website, waiting for their advisors.
insert("public.plar_requests", [
    dict(full_name="Priya Nair", email="priya.nair@students.demo.test", student_number="T00812345", program_id=Raw("(select id from public.programs where code = 'BCS')"), pathway="competency", courses=[], requested_lower=9, requested_upper=6,
         note="I've built and run the IT help desk at a community health centre for six years. Evenings are best to reach me.", advisor_id=P["advisor"], created_at=Raw("(current_date - 1 + time '19:12') at time zone 'America/Vancouver'")),
    dict(full_name="Tomás Reyes", email="tomas.reyes@students.demo.test", student_number="T00823456", program_id=Raw("(select id from public.programs where code = 'BBA')"), pathway="competency", courses=[], requested_lower=12, requested_upper=0,
         note="", advisor_id=P["advisor2"], created_at=Raw("(current_date - 2 + time '14:40') at time zone 'America/Vancouver'")),
])
insert("public.questionnaire_questions", [dict(x, level=Raw(f"'{x['level']}'::public.credit_level")) for x in questions])
insert("public.standard_comments", [dict(section=a, body=b, uses=R.randint(0, 30)) for a, b in T.LIBRARY])
insert("public.assessor_profiles", [dict(user_id=P[k], expertise=e, capacity=cap, availability=a, bio="Subject expert and PLAR assessor.") for k, (e, cap, a) in ASSESSORS.items()])
out.append("set session_replication_role = replica; -- skip triggers while loading history")
for t in rows:
    if t == "feedback_comments": rows[t] = [dict(r, kind=r["kind"]) for r in rows[t]]
    if t == "tasks": rows[t] = [dict(r, status=Raw(f"'{r['status']}'::public.task_status")) for r in rows[t]]
    insert(f"public.{t}", rows[t])
out.append("""set session_replication_role = origin;
-- Progress numbers, as the trigger would keep them.
update public.cases c set
  evidence_count = (select count(*) from public.documents d where d.case_id = c.id and d.kind = 'evidence'),
  sections_done = least(c.sections_total, (select count(distinct d.kind) from public.documents d where d.case_id = c.id
    and d.kind in ('cover_letter','resume','demonstration','evidence','reference') and (length(d.content) > 0 or d.file_path is not null)));
alter table public.cases disable trigger cases_set_updated_at;
update public.cases set updated_at = coalesce((select max(occurred_at) from public.case_events e where e.case_id = cases.id), updated_at);
alter table public.cases enable trigger cases_set_updated_at;
-- Admin → Testing: the case study as it starts, so it can be loaded again after testing.
select private.save_snapshot('""" + allc[0][0]["id"] + """', 'Alex Morgan · the start (as seeded)', true);""")
open(os.path.join(ROOT, "supabase", "seed.sql"), "w", encoding="utf8").write("\n".join(out) + "\n")

# The catalog alone, to add to a database without reseeding it: server/plar-api.sh psql < supabase/seed/catalog.sql
# Adds what is missing and changes nothing that's there.
seed_out, out = out, []
out.append("-- Generated by supabase/seed/build_seed.py from catalog.json. Adds missing programs, courses, outcomes and links; changes nothing already there.")
def upsert(table, rows, key):
    n = len(out); insert(table, rows)
    for i in range(n, len(out)): out[i] = out[i][:-1] + f"\non conflict ({key}) do nothing;"
upsert("public.programs", CATALOG_PROGRAMS, "code")
out.append("update public.programs p set name = x.name, source_url = x.source_url from (values " + ", ".join(f"({q(x['code'])}, {q(x['name'])}, {q(x['source_url'])})" for x in CATALOG_PROGRAMS) + ") x (code, name, source_url) where p.code = x.code;")
ALL = courses + catalog_courses
upsert("public.courses", [dict(x, level=Raw(f"'{x['level']}'::public.credit_level")) for x in ALL], "code")
upsert("public.criteria", [dict(x, course_id=Raw(f"(select id from public.courses where code = {q(next(k['code'] for k in ALL if k['id'] == x['course_id']))})") if x["course_id"] else None) for x in criteria], "code")
upsert("public.program_courses", [dict(program_id=r["program_id"], course_id=Raw(f"(select id from public.courses where code = {q(next(k['code'] for k in ALL if k['id'] == r['course_id']))})")) for r in PROGRAM_COURSES], "program_id, course_id")
open(os.path.join(HERE, "catalog.sql"), "w", encoding="utf8").write("\n".join(out) + "\n")
out = seed_out

# --- what each demo account should see (for harness/src/check.ts) -------------
def sees(key):
    pid = P[key]; role = [str(p["role"]) for p in people if p["id"] == pid][0]
    if "manager" in role or "director" in role: cs_ = [c for c, _ in allc]; tk = rows["tasks"]
    elif "admin" in role: cs_, tk = [], []
    elif "advisor" in role:
        cs_ = [c for c, _ in allc if c["advisor"] in (pid, None)]; ids = {c["id"]: c["student"] for c in cs_}
        tk = [x for x in rows["tasks"] if x["assignee_id"] == pid or ids.get(x["case_id"]) == x["assignee_id"]]
    elif "assessor" in role:
        on = {x["case_id"] for x in rows["case_assessors"] if x["assessor_id"] == pid}; cs_ = [c for c, _ in allc if c["id"] in on]; tk = [x for x in rows["tasks"] if x["assignee_id"] == pid]
    else: cs_ = [c for c, _ in allc if c["student"] == pid]; tk = [x for x in rows["tasks"] if x["assignee_id"] == pid]
    return len(cs_), len(tk)
L = ["// Generated by supabase/seed/build_seed.py. What each demo account should see, right after seeding.", f"export const TOTAL_PROFILES = {len(people)};", "export const expected: Record<string, { cases: number; tasks: number }> = {"]
for k, label in [("student", "student"), ("advisor", "advisor"), ("advisor2", "advisor2"), ("jordan", "assessor"), ("kai", "writer"), ("manager", "manager"), ("director", "director"), ("admin", "admin")]:
    a, b = sees(k); L.append(f"  {label}: {{ cases: {a}, tasks: {b} }},")
open(os.path.join(ROOT, "harness", "src", "expected.ts"), "w").write("\n".join(L + ["};", ""]))
print({k: len(v) for k, v in rows.items()}, len(people), "people")
