# Case study: Alex Morgan (synthetic)

Alex taught themself web design, has five years at a fictional Toronto startup, and asks for credit for **COMP 2681** and **COMP 3541** in TRU's Bachelor of Computing Science. Everything about Alex is made up; the two courses are real and paraphrased from TRU's public pages.

- `files/1-student/`: what the student uploads, one file per portfolio part (all PDF except the Word resume): cover letter, resume, two Demonstration of Learning files (one per course), 17 pieces of evidence in two PDFs, and a reference letter.
- `files/2-university/`: the two course outlines and a sample Program Plan.
- `content.py` is the source; `python3 build_documents.py` rebuilds the files.

## Gaps planted on purpose

A good first pass, by a person or by AI, should notice these:

| Where | What |
|---|---|
| Credit room | COMP 2231 is recommended before COMP 3541 and is still in progress. |
| Credit room | COMP 3261, COMP 3611 and COMP 2921 overlap in subject and are still to be taken: learning used here can't be used again there. |
| Resume | June to September 2021 is not accounted for. |
| Cover letter | Doesn't include the student number (T-ID). |
| Outcome 3541-2 | Very short: lists tools, shows experience but no learning, no example, no evidence. |
| Outcome 3541-6 | Only through a framework; no direct PHP-to-MySQL work (connections, prepared statements) is shown. |
| Evidence 10 | Says what it is but not why it is included. |
| Evidence | Outcome 3541-2 has no evidence at all. |
