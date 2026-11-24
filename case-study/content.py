"""The worked case study: Alex Morgan, a self-taught web designer asking for COMP 2681 and COMP 3541.

SYNTHETIC. Alex, the employer, the clients, the referee and every document are made up. Phone numbers use
the fictional 555-01xx range and emails use example.test. The two courses are real: their descriptions and
outcomes are paraphrased from TRU's public course pages (see source_url); check the live page before relying
on them. Used by build_documents.py (files to upload), and by supabase/seed/build_seed.py (seed data).
"""

STUDENT = dict(name="Alex Morgan", t_id="T00612345", email="alex.morgan@example.test", phone="416-555-0142",
               address="28 Sample Lane, Toronto, ON M4B 1B3", site="alexmorgan.example.test")
EMPLOYER = "Mapleframe Labs Inc."
REFEREE = dict(name="Dana Whitlock", title="Co-founder and Chief Technology Officer", email="dana.whitlock@mapleframe.example.test", phone="647-555-0119")

COURSES = [
    dict(code="COMP 2681", title="Web Site Design and Development", credits=3, level="lower",
         source_url="https://www.tru.ca/distance/courses/comp2681.html",
         recommended="COMP 1130 or COMP 1131 (C or better)",
         description="An introduction to client-side web design and development: how the web and HTTP work, structuring pages with HTML, styling and laying them out with CSS, and adding behaviour with JavaScript.",
         topics=["The internet and the web", "HTML5", "CSS", "Page layout", "Graphic design with CSS", "Designing for mobile", "Tables and columns", "Web forms", "Multimedia", "JavaScript basics", "Arrays, loops and conditions", "Events and styles", "Document nodes and style sheets"],
         assessments=["Five assignments (25%)", "Test on modules 1 to 8 (10%)", "Project (25%)", "Final exam (40%)"],
         outcomes=[
             ("2681-1", "Explain core web design concepts and their challenges", "Can discuss the fundamentals of web design and the problems designers have to solve."),
             ("2681-2", "Build and maintain static web pages", "Designs, develops, implements and maintains typical static pages with current web technologies."),
             ("2681-3", "Build and maintain dynamic web pages", "Designs, develops, implements and maintains pages that respond to the user, with current web technologies."),
             ("2681-4", "Complete a web project", "Takes a web project from design through development to a finished, working site."),
         ]),
    dict(code="COMP 3541", title="Web Site Design and Programming", credits=3, level="upper",
         source_url="https://www.tru.ca/distance/courses/comp3541.html",
         recommended="COMP 2231",
         description="Reviews client-side technology, then moves to advanced HTML, CSS and JavaScript for rich interfaces, and server-side work: PHP scripting, three-tier applications with a database, and asynchronous communication for fast partial page updates.",
         topics=["Getting started with web programming", "A simple dynamic web application", "Relational databases and MySQL", "PHP with a MySQL database", "The MVC pattern", "Cookies, sessions and functions", "Advanced PHP", "A secure, database-driven site"],
         assessments=["Three assignments (30%)", "Reflection paper (5%)", "Project proposal, application and presentation (35%)", "Two quizzes (10%)", "Final exam (20%)"],
         outcomes=[
             ("3541-1", "Understand the main areas and challenges of web programming", "Explains the parts of a web application and what makes building one difficult."),
             ("3541-2", "Tell web technologies apart", "Distinguishes related web technologies and knows when each one fits."),
             ("3541-3", "Use advanced HTML5, CSS3 and JavaScript", "Applies advanced features of the client-side languages."),
             ("3541-4", "Use a server-side language (PHP)", "Writes server-side programs in PHP."),
             ("3541-5", "Use a relational database (MySQL)", "Designs and works with a relational database in MySQL."),
             ("3541-6", "Use PHP to work with a MySQL database", "Connects PHP to MySQL to read and change data safely."),
             ("3541-7", "Build static pages and interactive applications", "Designs and implements static pages and interactive web applications."),
             ("3541-8", "Build dynamic web applications", "Designs and implements dynamic, data-driven web applications."),
             ("3541-9", "Build applications that communicate asynchronously", "Designs and implements applications that update without reloading the page."),
         ]),
]

# Bachelor of Computing Science (TRU Open Learning): a simplified Program Plan for the case study.
PROGRAM_URL = "https://www.tru.ca/distance/programs/bachelor-of-computing-science.html"
PLAN = [
    ("COMP 1131", "Computer Programming 1", "lower", "Required", "completed", "B+"),
    ("COMP 1231", "Computer Programming 2", "lower", "Required", "completed", "B"),
    ("MATH 1701", "Discrete Mathematics 1", "lower", "Required", "completed", "C+"),
    ("ENGL 1101", "Introduction to University Writing", "lower", "Required", "completed", "B"),
    ("CMNS 1291", "Introduction to Professional Writing", "lower", "Required", "completed", "B+"),
    ("COMP 2131", "Introduction to Computer Systems", "lower", "Required", "completed", "B"),
    ("ECON 1901", "Principles of Microeconomics", "lower", "Non-science elective", "transfer", "Transferred from a college certificate"),
    ("COMP 2231", "Data Structures and Algorithms", "lower", "Required", "in_progress", "Recommended before COMP 3541"),
    ("MATH 1651", "Mathematics for Computing Science", "lower", "Required", "in_progress", ""),
    ("COMP 2161", "Mobile Application Development 1", "lower", "Required", "remaining", ""),
    ("COMP 2211", "Programming Methods", "lower", "Required", "remaining", ""),
    ("COMP 2681", "Web Site Design and Development", "lower", "Required", "remaining", "Asking for PLAR credit"),
    ("COMP 2921", "Software Architecture and Design", "lower", "Required", "remaining", ""),
    ("COMP 3261", "Internet and Security Issues", "upper", "Required", "remaining", ""),
    ("COMP 3271", "Computer Networks", "upper", "Required", "remaining", ""),
    ("COMP 3411", "Operating Systems", "upper", "Required", "remaining", ""),
    ("COMP 3451", "Human-Computer Interaction Design", "upper", "Required", "remaining", ""),
    ("COMP 3521", "Software Engineering", "upper", "Required", "remaining", ""),
    ("COMP 3541", "Web Design and Programming", "upper", "Required", "remaining", "Asking for PLAR credit"),
    ("COMP 3611", "Database Systems", "upper", "Required", "remaining", ""),
    ("COMP 3711", "Applied Artificial Intelligence", "upper", "Required", "remaining", ""),
    ("COMP 4911", "Computing Science Project", "upper", "Required", "remaining", ""),
]

RESUME = """# Alex Morgan
T00612345 · alex.morgan@example.test · 416-555-0142 · 28 Sample Lane, Toronto, ON M4B 1B3 · alexmorgan.example.test

## Formal education: credits applied
- **January 2025 to present, part time.** Bachelor of Computing Science, TRU Open Learning. Completed: COMP 1131, COMP 1231, MATH 1701, ENGL 1101, CMNS 1291, COMP 2131. In progress: COMP 2231, MATH 1651.
- **September 2018 to April 2019, full time.** Business Foundations certificate, Lakeshore Sample College, Toronto. Microeconomics transferred as ECON 1901.

## Informal education: credits not applied
- **May 2019 to August 2020, self-directed, about 15 hours a week.** Taught myself HTML, CSS and JavaScript from browser documentation, open courses and by rebuilding sites I admired.
- **January 2021 to May 2021, self-directed, about 10 hours a week.** PHP and MySQL, by building a booking site for a friend's bike shop.
- **March 2023, two days.** Accessibility testing workshop, Toronto (no credit).

## Employment
- **October 2021 to present, full time.** Web designer, then senior web designer (since June 2024), Mapleframe Labs Inc., Toronto. A 14-person startup that builds booking and membership sites for community organisations. I design, build and maintain client sites and the company's own booking product in PHP (Laravel), MySQL, HTML, CSS and JavaScript. I review other designers' code and run our accessibility checks.
- **September 2020 to May 2021, part time.** Freelance web designer, Toronto. Five small-business sites, hand-built in HTML, CSS and JavaScript.
- **May 2019 to August 2020, part time.** Barista, Cornerstone Sample Café, Toronto.

## Volunteer
- **2022 to present, about 4 hours a month.** Website volunteer, Riverdale Sample Food Bank. I rebuilt the volunteer sign-up pages and keep them running.
- **2024 to present.** Mentor at a free Saturday coding club for teenagers.

## Hobbies and interests
- Typography, cycling, and rebuilding old web pages from memory to see how layout has changed.
"""

COVER_LETTER = """# Cover letter

November 2026

Dear Assessors and PLAR Director,

I am asking for credit for two courses in my Bachelor of Computing Science: **COMP 2681, Web Site Design and Development (3 lower-level credits)** and **COMP 3541, Web Site Design and Programming (3 upper-level credits)**.

I learned web design on my own before I ever worked in it. For fifteen months I rebuilt pages until I understood why they worked, then I took on small clients, and since October 2021 I have worked full time at Mapleframe Labs, a Toronto startup that builds booking and membership sites for community organisations. I have moved from fixing style sheets to designing whole products, and from copying patterns to choosing between them and explaining why.

I am not asking for credit for the years. I am asking because I can show the learning behind each outcome: how I decide, what went wrong, and what I now do differently. I plan to take every other course in the degree.

Thank you for your time.

Alex Morgan
"""

CONTENTS = """# Table of contents
1. Cover letter
2. Resume
3. Written responses: COMP 2681 (4 outcomes)
4. Written responses: COMP 3541 (9 outcomes)
5. Evidence list
6. Evidence 1 to 18
"""

RESPONSES = {
"2681-1": """When I started, I thought web design meant making a page look like the picture. The first site I was paid for taught me otherwise. The owner of a bike shop opened it on an old phone in bright sun, could not read the grey text and could not press the button. The design was exactly what I had drawn, and it failed.

From that I learned to treat a page as something that has to survive conditions I do not control: screen size, connection, eyesight, language and patience. I now start from content and order, not from a picture. I check that the page makes sense with no style sheet at all, then add layout, then decoration. I learned that the hard part is trade-offs. A large photo sets a mood but slows the first view on a phone. A menu hidden behind an icon saves space but people with tremors miss it.

At Mapleframe I turned this into a short design check we use before any build: who is in a hurry here, what is the one thing they came for, and what happens if an image or script does not load (Evidence 1 and 2). When a client asked for text over a moving video, I showed them contrast measurements and two alternatives instead of arguing about taste, and they chose the still image. The principle I took from that is that most design disagreements are really about different users, so I bring the users into the room.""",
"2681-2": """I have built more than thirty static pages that are still online, so most of what I learned is about keeping pages alive, not only making them.

My early pages used one long style sheet, and changing a colour meant searching for forty values. After breaking a client's footer twice I learned to name things by purpose, keep spacing and colour as variables, and separate layout from decoration. I use semantic elements because a heading that is a real heading works for search, for screen readers and for me six months later. I learned grid and flexible boxes by rebuilding the same page with each and noting where each became awkward: grid when I need rows and columns to agree, flexible boxes when items decide their own size.

The food bank sign-up page (Evidence 3) is the example I am proudest of. It is plain HTML and CSS, loads in under a second on a slow phone, and has been edited by four volunteers who do not code, because I wrote short comments where the content goes. Maintaining it taught me that a static page is finished when someone else can change it safely. I keep the source in version control with small, described changes, and check pages with a validator and a keyboard before publishing (Evidence 4).""",
"2681-3": """My first scripts worked by accident. I changed the page directly from every button, so two buttons could disagree about what was on screen. A booking form I built in 2021 let someone choose a date that had just been taken, because the calendar and the summary each kept their own copy of the truth.

Fixing it taught me to keep one source of information and redraw from it, to listen for events on a parent element, and to treat every input as possibly wrong. I learned to make the page usable first without script and then better with it: the form posts normally, and JavaScript adds instant checks and a running total. For the membership calculator (Evidence 5) I used arrays of plan objects and one function that turns the current choice into the page, so adding a plan is one new line.

I also learned to think about people using assistive technology. When a section updates, I move focus or announce the change, because a silent change does not exist for someone who cannot see it. In code review I now ask two questions: what happens if this runs twice, and what does the person hear? (Evidence 6)""",
"2681-4": """The project I would use is the rebuild of the Riverdale Sample Food Bank's volunteer pages, which I planned, designed, built and handed over between January and April 2022 (Evidence 3 and 7).

I began by sitting with two coordinators for an afternoon. They wanted a new look, but watching them work showed the real problem was that volunteers phoned to ask which shift was full. I wrote a one-page brief, sketched three layouts, and tested the sketches with five volunteers on paper. Two of the three failed in the same place, so I learned it was the wording, not the layout.

I built it in short steps and published each one, kept a list of known problems, and tested on borrowed phones. I underestimated content: the text arrived three weeks late and was twice as long. I now ask for real content before I design. At handover I wrote a two-page guide and watched a coordinator follow it without help, then fixed the three places where she stopped. Phone calls about shifts dropped, by their count, from about twenty a week to four. If I did it again I would agree on how we would measure success before starting.""",
"3541-1": """A web application is a conversation between machines that do not trust each other, over a connection that may drop at any moment. I did not see it that way until our booking product charged a member twice in 2023. The browser sent the request, the connection dropped after the server had finished, and the browser tried again.

Working through that failure gave me a map of the main areas: the client that shows and collects, the server that decides, the database that remembers, and the protocol between them that forgets everything after each request. The hard problems live on the borders. State has to be rebuilt each time with a session. Input has to be checked again on the server even when the page has checked it. Two people can act at once. Anything sent can be read, changed or repeated.

The fix was a one-time key with each payment request, checked inside a database transaction (Evidence 8). The principle I carry is to ask, at each border, what if this is late, missing, repeated or hostile? I use those four words when planning features, and I taught them to the two junior designers I mentor.""",
"3541-2": """I have used several tools. HTML gives structure, CSS gives style and JavaScript gives behaviour. PHP runs on the server and JavaScript usually runs in the browser. MySQL stores data. At work we use Laravel, which is a framework for PHP, and I have also tried other frameworks for small things.

I choose based on the project.""",
"3541-3": """I reach for advanced features when they remove work or exclude fewer people, and I have learned to check both claims.

In our booking calendar (Evidence 9) I use CSS grid areas that rearrange for narrow screens without changing the order a screen reader follows, container queries so the same card works in a sidebar and a full page, and custom properties for each client's theme. In HTML I use the dialog element and native form validation, because they come with keyboard behaviour I used to write badly by hand. In JavaScript I use modules, async functions, and an observer to load images only when needed.

I learned restraint the hard way. In 2022 I animated the calendar with script, and it stuttered on older phones. Measuring showed layout was being recalculated on every frame. Moving to transforms, and turning the motion off for people who ask for less, fixed it. Since then I set a budget before adding anything: first view under two seconds on a mid-range phone. When a feature breaks the budget I look for the older, simpler way first (Evidence 10).""",
"3541-4": """I learned PHP by writing it badly: one file that printed HTML, read the form and talked to the database. It worked until I had to change it.

Rebuilding that file for the bike shop, I separated deciding from showing, and wrote functions that take values and return values so I could test them without a browser. I learned sessions and cookies by building a login from scratch, then learned why I should not: I had stored a predictable token. Reading about it led me to password hashing, regenerating the session at login, and limiting attempts, which I later added to Mapleframe's own login (Evidence 11).

At work I write PHP every day, mostly in Laravel: routes, controllers, validation, queued jobs and tests. Knowing plain PHP first means I can see what the framework is doing. When a queued email job silently failed, I traced it to a closure that could not be serialised, which I would not have understood from the framework's documentation alone. I now write a test for the failure before the fix. Evidence 12 is a module I wrote for membership renewals, with its tests and the review comments I answered.""",
"3541-5": """I design tables by asking what must never be true. In the first booking schema I copied the member's name into each booking. When someone changed their name, reports showed two people. That taught me normalisation in a way a definition had not: each fact should live in one place.

Our current schema (Evidence 13) has members, spaces, bookings and payments with foreign keys, and a unique rule that stops two active bookings for one space and time. I learned indexes by measuring. A report took eleven seconds; the query plan showed it reading every row. A combined index on space and start time brought it under a tenth of a second, but made writes slightly slower, so I learned that an index is a trade, not a gift.

I also learned transactions from the double charge I described earlier. I now think about what the database should refuse even if the program is wrong. I practise restoring backups twice a year, because in 2024 we discovered that our nightly backup had been saving an empty file for nine days.""",
"3541-6": """Most of my work with PHP and MySQL goes through Laravel's object-relational mapper. I define models and relations, eager-load related rows to avoid repeated queries, and write migrations so that every copy of the database is the same. In Evidence 12 the renewal module finds memberships due to expire, updates them and records a payment inside one transaction.

The mapper protects me from injection by binding values for me, and I know not to build queries by joining strings. I found one place in our older code that did this in a search box and replaced it with the query builder.""",
"3541-7": """I see static and interactive as two ends of one scale, and choose the least that will do the job. The food bank page is static because its content changes weekly and its readers have old phones. The membership calculator is interactive in the browser because the answer depends only on what the person types. The booking calendar needs the server because the truth is shared.

I learned this by over-building. In 2022 I made a small brochure site as a single-page application. It was slow to open, broke the back button, and the client could not edit it. I rebuilt it as static pages in two days and it has not needed me since. I now write a short note before each build: what changes, how often, who changes it, and what must work without script (Evidence 2). For interactive work I plan states first, including empty, loading, failed and finished, because the first design of almost everyone, including me, forgets three of the four (Evidence 5 and 9).""",
"3541-8": """The booking product (Evidence 9, 13 and 14) is the largest dynamic application I have designed. It serves eleven organisations, each with its own spaces, prices and rules. I joined when it was a set of scripts and led its move to a model, view and controller structure over eight months.

The decision I learned most from was how to separate organisations. I first put a filter in every query, and in testing found two screens where I had forgotten it, which would have shown one group's members to another. I moved the rule into one place that every query passes through, and wrote a test that fails if a new table is missing it. The lesson was that a rule that depends on remembering will be forgotten.

I also learned to release in small steps. We ran the old and new booking screens side by side for a month and compared their results each night. That found a daylight-saving error that would have double-booked a hall. I keep a written record of design decisions, with the options we rejected, so the next person can disagree with the reasons and not only the result (Evidence 14).""",
"3541-9": """I added asynchronous updates to the booking calendar so that choosing a space shows its free times without reloading the page (Evidence 9 and 15).

The first version had a fault I did not expect: if someone clicked quickly, an earlier answer could arrive after a later one and show the wrong times. I learned to cancel the earlier request and to check that an answer still matches the current question before drawing it. I also learned to design for waiting. People clicked again when nothing happened, so I show progress after a short delay, keep the old times visible but dimmed, and say plainly when something fails and what to do.

On the server I return only the data needed, with an honest status code, and check permission again, because the address can be called by anyone. For many organisations at once I cache free times for thirty seconds and clear the cache when a booking is made. If script fails entirely, the form still works with a full page load. Measured on a mid-range phone, changing space went from three seconds to about a third of a second.""",
}

# (number, title, outcomes, description (what it is and why), kind of file content)
EVIDENCE = [
    ("1", "Design check used before every build", ["2681-1"], "The one-page design check I wrote at Mapleframe in March 2023 and still update. Included because it shows how I turn design principles into questions a team can use."),
    ("2", "Two decision notes: static, interactive or server", ["2681-1", "3541-7"], "Two short notes I wrote in 2024 before building client sites. Included because they show me choosing the least technology that does the job, with reasons."),
    ("3", "Food bank volunteer pages: source and screens", ["2681-2", "2681-4"], "HTML and CSS of the volunteer pages I rebuilt in 2022, with screen images. Included because it is complete, still in use and edited by people who do not code."),
    ("4", "Validator and keyboard test results", ["2681-2"], "Results from my checks of the food bank pages in May 2026. Included because it shows how I maintain static pages after launch."),
    ("5", "Membership calculator: JavaScript source", ["2681-3", "3541-7"], "The calculator I wrote in 2023, with comments. Included because it shows one source of information, events and states."),
    ("6", "Code review notes I gave a junior designer", ["2681-3"], "Four review comments from February 2025, with names removed. Included because explaining a rule to someone else shows I understand it."),
    ("7", "Food bank project brief, sketches and handover guide", ["2681-4"], "The brief, three sketches, test notes and the two-page guide from 2022. Included because it shows the whole project, including what I got wrong."),
    ("8", "Double charge: incident note and fix", ["3541-1", "3541-5"], "My incident note from September 2023 and the code for the one-time key. Included because it shows how I reason about failure between client, server and database."),
    ("9", "Booking calendar: interface source and screens", ["3541-3", "3541-7", "3541-8", "3541-9"], "Parts of the calendar's HTML, CSS and JavaScript, with screens at three widths. Included because most of my advanced client-side work is here."),
    ("10", "Performance audit, spring 2026", ["3541-3"], "Before and after measurements of the calendar on three phones."),
    ("11", "Login hardening: PHP source", ["3541-4"], "The login code before and after my changes in 2024. Included because it shows PHP sessions, hashing and limits written and explained by me."),
    ("12", "Membership renewal module: PHP, tests and review", ["3541-4", "3541-6"], "A Laravel module I wrote in 2025 with its tests and review comments. Included because it shows PHP working with MySQL inside a transaction."),
    ("13", "Booking database schema and query plans", ["3541-5", "3541-8"], "The schema, two query plans and the index change from 2024. Included because it shows database design decisions and their costs."),
    ("14", "Design decision record for the booking product", ["3541-8"], "Seven decisions from 2023 to 2025, with the options we rejected. Included because it shows how I separated organisations' data and released safely."),
    ("15", "Asynchronous availability: source and measurements", ["3541-9"], "The request handling code and timings from 2025. Included because it shows cancelling, checking and recovering from failure."),
    ("16", "Letter of reference, Mapleframe Labs", ["2681-4", "3541-4", "3541-8"], "Letter from my manager, dated October 2026. Included because it confirms my role, dates and what I did myself."),
    ("17", "Work samples list with dates and my part", ["2681-2", "3541-7"], "Twelve sites with dates and exactly which parts I made. Included so that assessors can see what is mine and what is the team's."),
    ("18", "Coding club lesson plan", ["2681-1", "2681-3"], "A two-hour lesson I wrote for teenagers in 2025. Included because teaching events and structure made me explain them simply."),
]

REFERENCE_LETTER = f"""{EMPLOYER}
410 Sample Street, Toronto, ON

October 14, 2026

To the PLAR assessors, Thompson Rivers University

I am the co-founder and chief technology officer of {EMPLOYER} and have managed Alex Morgan since October 2021. Alex was hired as a web designer and became our senior web designer in June 2024.

Alex designs and builds client sites and our own booking product. Alex wrote most of the calendar interface and the availability requests, led the move of the booking product to a model, view and controller structure, and designed the current booking tables together with one other developer. The hardening of our login was Alex's own work from start to finish, as was the membership renewal module, which I reviewed.

What stands out is how Alex learns. After a customer was charged twice in 2023, Alex wrote the incident note, proposed the fix, and then taught the team the four questions we still ask at every boundary: late, missing, repeated or hostile.

I would be glad to confirm any of this.

{REFEREE['name']}
{REFEREE['title']}
{REFEREE['email']} · {REFEREE['phone']}
"""

PLANTED = [
    ("Credit room", "COMP 2231 is recommended before COMP 3541 and is still in progress."),
    ("Credit room", "COMP 3261, COMP 3611 and COMP 2921 overlap in subject and are still to be taken: learning used here can't be used again there."),
    ("Resume", "June to September 2021 is not accounted for."),
    ("Cover letter", "Doesn't include the student number (T-ID)."),
    ("Outcome 3541-2", "Very short: lists tools, shows experience but no learning, no example, no evidence."),
    ("Outcome 3541-6", "Only through a framework; no direct PHP-to-MySQL work (connections, prepared statements) is shown."),
    ("Evidence 10", "Says what it is but not why it is included."),
    ("Evidence", "Outcome 3541-2 has no evidence at all."),
]
