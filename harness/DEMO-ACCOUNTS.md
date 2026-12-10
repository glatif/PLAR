# Demo accounts

These accounts live in PLAR's own Supabase on the OVH server (and in the older cloud project `plar-dev`) and only see **synthetic** data. They're for testing and demos. Never reuse them anywhere that holds real student information.

**Password for every account: `demo1234`**

There are three ways in, locally and on https://plar.airl.ca:

- **Demo accounts** panel on `/sign-in`: one click signs you in.
- **Sign in with Microsoft** (demo for now): pick an account from the list. TRU's Microsoft Entra ID replaces this later.
- Type the email and password into the form.

The platform has six roles. Advisors also book interviews (there is no separate coordinator role).

| Who | Email | Role | What you'll see |
|---|---|---|---|
| Alex Morgan | `student@demo.test` | Student | The case study: asking for COMP 2681 and COMP 3541. Starts at the credit-room check |
| Sam Patel | `advisor@demo.test` | Advisor | 23 students at every stage, and one waiting for an advisor |
| Maria Laurent | `advisor2@demo.test` | Advisor | A different caseload of 14, with extension requests |
| Jordan Rivera | `assessor@demo.test` | Assessor | Chair or writer on 13 cases: rating, interviews, reports |
| Kai Thompson | `writer@demo.test` | Assessor | The other half of several pairs |
| Lee Chen | `manager@demo.test` | PLAR Manager | Every case, approvals, assigning, reports, workload, insights |
| Pat Okafor | `director@demo.test` | PLAR Director | Every case, decisions, concerns and an appeal, insights |
| Ghazanfar Latif | `glatif@tru.ca` | Admin | People, roles, case status, AI settings and activity, workflow |

52 synthetic cases over three months. Other people in them can't sign in. Dates are relative to the day the seed was loaded. Signed in as Alex, **Fill with the case study** adds the sample answers and portfolio; the files to upload by hand are in `case-study/files/1-student`.

## Resetting the demo data

The seed clears the previous demo data and loads it fresh. Ticked tasks go back to their original state.

```bash
server/plar-api.sh seed      # PLAR's server Supabase
cd harness && npm run check  # confirms every account sees exactly what it should
```

An admin can also add, change, reset or deactivate accounts from **Admin → People**. Resetting a demo account's password there breaks its one-click demo sign-in until you run the seed again.
