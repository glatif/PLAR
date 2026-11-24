"""Wording for the synthetic seed. Everything here is made up, apart from the competency names (TRU's 8 Critical Competencies)."""

COMPETENCIES = [
    ("C1", "Communication", "Communicates clearly in familiar situations.", "Adapts communication to people and purpose, and explains the choices.",
     ["Can you explain a task so that someone new can do it?", "Have you written instructions or reports other people used?", "Do you check that people understood you?"],
     ["Have you changed how you communicate because of who you were talking to, and can you say why?", "Can you describe a time a message failed and what you changed in general afterwards?", "Have you presented a difficult case to people who disagreed with you?"]),
    ("C2", "Teamwork and Leadership", "Understands roles and contributes to a group.", "Chooses how to lead by situation and reflects on the results.",
     ["Have you worked in a team with shared goals?", "Can you describe your usual role in a group?", "Have you helped a new person settle in?"],
     ["Have you led people who did not report to you?", "Can you explain why one way of leading worked and another did not?", "Have you settled a conflict in a way that lasted?"]),
    ("C3", "Information Gathering and Organization", "Finds, sorts and keeps information in order.", "Judges sources and turns information into action.",
     ["Do you know where to find reliable information in your field?", "Do you keep records other people can follow?", "Have you compared two or more sources before deciding?"],
     ["Have you designed a way for others to collect or organise information?", "Can you explain why you trusted one source over another?", "Have you changed a plan because of what your information showed?"]),
    ("C4", "Problem Solving and Decision-Making", "Works through everyday problems and chooses between options.", "Uses models, weighs consequences and explains decisions, including ethical ones.",
     ["Have you fixed a problem that kept coming back?", "Do you consider more than one option before acting?", "Have you asked for help at the right time?"],
     ["Can you describe a decision where every option had a cost?", "Do you use a method for solving problems that you could teach?", "Have you dealt with an ethical side to a decision?"]),
    ("C5", "Numeracy", "Uses numbers accurately in daily work.", "Interprets data and explains what it does and does not show.",
     ["Do you work with budgets, measures, schedules or counts?", "Do you check that a number makes sense?", "Can you read a chart or table and explain it?"],
     ["Have you used data to change a decision?", "Can you explain the limits of a figure you have used?", "Have you built a forecast, budget or model?"]),
    ("C6", "Critical and Creative Thinking", "Questions assumptions and suggests ideas.", "Weighs evidence, handles uncertainty and combines ideas into something new.",
     ["Do you ask why something is done the way it is?", "Have you suggested an improvement that was used?", "Can you tell fact from opinion in your field?"],
     ["Have you had to decide with incomplete or conflicting evidence?", "Have you combined ideas from different places to solve something?", "Can you describe changing your mind because of evidence?"]),
    ("C7", "Independent Learning and Intellectual Maturity", "Learns on their own and is open to feedback.", "Plans their own learning and reflects on how their views have changed.",
     ["Have you taught yourself something you needed for work or life?", "Do you look for feedback?", "Have you kept learning after something went wrong?"],
     ["Can you explain how you learn best and how you know?", "Have you changed a firmly held view?", "Have you planned your own learning over months or years?"]),
    ("C8", "Applied Knowledge and Skills", "Uses skills from their field reliably.", "Transfers expertise to new situations and explains the principles.",
     ["Do you have skills other people rely on?", "Can you do your work well without being supervised?", "Have you trained someone in your skills?"],
     ["Have you used your expertise in a completely different setting?", "Can you explain the principles behind what you do?", "Have you improved how something is done in your field?"]),
]

# Short portfolio passages per competency. {job} {place} {people} {thing}
PASSAGES = {
    "C1": ["As {job} at {place}, I wrote a one-page handover that replaced a twenty-minute conversation. The first version failed because I wrote what I knew and not what {people} needed first. I learned to ask the reader to use it in front of me. Now I test every instruction with one person who has never done the task, and I change the order before I change the words.",
           "{people} at {place} heard the same news three different ways. I learned that timing and channel carry meaning. For changes that affect pay or hours I now speak first, then write, then check back after two days. I learned this after a careful email was read as a warning."],
    "C2": ["When two people on my team at {place} stopped speaking, I first tried to settle it for them. It came back within a week. I learned to ask each of them what they needed to do good work, and to let them make the agreement. Since then I spend more time on agreeing how we work than on the work itself.",
           "I led {thing} without being anyone's manager. I learned that people followed when they could see the next step and who it helped. I now begin by asking what would make this easier for each person, and I share credit by name."],
    "C3": ["{place} kept three lists of the same {people}. I compared them and found one in six entries disagreed. I learned to ask who uses a record and what decision depends on it. I made one list with an owner and a date for each entry, and a rule for what happens when two sources disagree.",
           "Before {thing} I gathered four sources, and trusted the neatest one. It was two years old. I now check who made a source, when and why, and I write down what would change my mind."],
    "C4": ["{thing} kept failing on Mondays. I had treated each failure as new. When I wrote them in order I saw they followed a weekend handover. I learned to look for what is the same before looking for what is wrong. The fix was a two-line checklist, and I now review it every month.",
           "I had to choose between a faster option and a fairer one. I listed who would carry the cost of each. I chose the slower option and explained why to {people}. I learned that people accept a decision they disagree with when they can see how it was made."],
    "C5": ["I manage a budget of about $48,000 at {place}. I used to watch the total. After running short in March I learned to watch the rate: what we had spent against how much of the year had passed. I now report the rate and a range, and I say what the range depends on.",
           "The average wait at {place} looked fine, but {people} were unhappy. I charted the waits and saw most were short and a few were very long. I learned that an average can hide the people who matter, and I now report how many wait longer than we promised."],
    "C6": ["Everyone at {place} believed {people} left because of pay. I asked twelve who had left. Nine named their schedule. I learned to test the story everyone tells. I am also careful: twelve people is a small group, so I checked it against two years of records before suggesting a change.",
           "I borrowed an idea from a hospital's bed board to plan {thing}. Some of it did not fit, because our days are less predictable. Choosing what to keep taught me to look for the principle in an idea and not its shape."],
    "C7": ["I taught myself what I needed for {thing} in evenings over five months. I first copied others. I learned more when I kept a short log of what confused me and returned to it a week later. I now plan my learning around the questions in that log.",
           "I used to think asking for help showed weakness. A supervisor at {place} asked me for help in front of everyone. I saw how it made others safer. I now ask early, and I tell new people what I do not know."],
    "C8": ["As {job} I can carry out {thing} without supervision, and I have trained six others. Training them taught me the principle under the steps: slow down at the point where a mistake cannot be undone. I used the same principle when I volunteered in a community kitchen.",
           "My skills from {place} transferred when I helped a neighbourhood group with {thing}. The tools were different, but planning backwards from the moment of need was the same. I can now explain that rule to people outside my field."],
}

JOBS = [
    ("a restaurant manager", "Harbour Sample Grill", "servers", "a new ordering system"), ("an early childhood educator", "Little Pines Sample Centre", "families", "the outdoor program"),
    ("a dispatcher", "Northline Sample Transport", "drivers", "the night schedule"), ("a retail supervisor", "Cedar Sample Home Store", "part-time staff", "the spring stock count"),
    ("a community outreach worker", "Riverbend Sample Society", "volunteers", "the winter shelter plan"), ("an office administrator", "Summit Sample Dental", "patients", "the records move"),
    ("a site supervisor", "Keystone Sample Builders", "crew members", "the safety briefings"), ("a hotel front desk lead", "Lakeview Sample Inn", "guests", "the group bookings"),
    ("a care aide", "Maple Sample House", "residents", "the mealtime routine"), ("a warehouse lead", "Interior Sample Supply", "pickers", "the returns process"),
    ("a bookkeeper", "Juniper Sample Accounting", "clients", "the month-end close"), ("an event coordinator", "Open Sky Sample Events", "vendors", "the summer festival"),
]

EVIDENCE = ["Letter of reference", "Performance review", "Training certificate", "Procedure I wrote", "Project summary", "Schedule before and after", "Budget sheet", "Survey results and notes",
            "Meeting notes", "Email of thanks from a client", "Photo of the new layout", "Workshop slides", "Incident review", "Newsletter article", "Volunteer log", "Checklist I designed", "Data chart", "Reflection journal pages"]

FIRST = "Aisha Noah Grace Omar Chloe Ravi Hannah Marcus Taylor Priya Liam Mei Daniel Sofia Ethan Leila Mateo Ingrid Kofi Yuki Bronwyn Tomas Anika Jonah Fatima Declan Rosa Callum Nadia Owen Zara Felix Amara Hugo Simone Arjun Freya Lucas Imani Theo Paloma Silas Renee Gabriel Wren Adele Bashir Corinne Dev Elena Farid Gemma".split()
LAST = "Rahman Tremblay Lee Haddad Dubois Menon Fischer Bell Brooks Nair OConnor Wong Okoro Martins Clarke Farahani Silva Larsen Mensah Tanaka Pugh Novak Kapoor Reid Aziz Murphy Delgado Fraser Petrov Hughes Malik Weber Diallo Laurent Baptiste Shah Lind Moreau Otieno Vance Reyes Webb Gagnon Costa Hale Roy Khan Blake Iyer Marin Noori Quinn".split()

LIBRARY = [
    ("Speaking to learning", "This gives a clear picture of what you did. What did you understand afterwards that you didn't before?"), ("Speaking to learning", "It may help to tell this as a moment: what did you expect, what happened, and what did you take from the difference?"),
    ("Speaking to learning", "Two people could do this same task and learn different things. What was yours?"), ("Speaking to learning", "I'd encourage you to add where you've used this learning since."),
    ("Choosing examples", "You have several good examples here. Choosing the one that stretched you most would give it more room."), ("Choosing examples", "For upper-level credit, an example where you weighed options or changed an approach would help."),
    ("Evidence", "Could you add a sentence on why this piece is included, so the reader knows what to look for?"), ("Evidence", "Mention this piece by number where you talk about it, as well as at the end of the section."),
    ("Evidence", "A short caption answering who, what, where, when and why will help the assessors."), ("Structure", "Consider opening with the situation in two sentences, so there is more space for the learning."),
    ("Structure", "This section runs long. Which paragraph could you let go without losing the point?"), ("Communication", "You describe the message clearly. How did you decide on that way of giving it?"),
    ("Teamwork and leadership", "What did you learn about how you lead from the time it didn't work?"), ("Problem solving", "What options did you set aside, and why?"),
    ("Numeracy", "You use figures well here. What do they not show?"), ("Critical thinking", "What might someone who disagrees say, and how would you answer?"),
    ("Independent learning", "How did you know you'd learned it?"), ("Applied knowledge", "Could you name the principle under this, so it could be used somewhere else?"),
    ("Encouragement", "This is moving in a helpful direction. The added detail brings the learning forward."), ("Encouragement", "Thank you for including what went wrong. It shows your thinking."),
    ("Double counting", "This seems close to a course already in your Program Plan. Let's make sure the learning you describe is different."), ("Resume", "There's a gap between these two dates. A short line is enough."),
    ("Cover letter", "Please add your student number and the number of credits at each level."), ("Format", "Please number the pages and check that the links open."),
]
