// Synthetic demo accounts created by supabase/seed.sql. They only ever see synthetic data.
// The full list, with the password, is in harness/DEMO-ACCOUNTS.md. Counts come from the seed generator.
import { expected, TOTAL_PROFILES } from "./expected.js";

export { TOTAL_PROFILES };
export const DEMO_PASSWORD = "demo1234";

export type DemoUser = { email: string; name: string; role: string; cases: number; tasks: number };

const user = (key: string, email: string, name: string, role: string): DemoUser => ({ email, name, role, ...expected[key] });

/** What each demo account should be able to see, right after seeding. */
export const demoUsers = {
  student: user("student", "student@demo.test", "Alex Morgan", "student"),
  advisor: user("advisor", "advisor@demo.test", "Sam Patel", "advisor"),
  advisor2: user("advisor2", "advisor2@demo.test", "Maria Laurent", "advisor"),
  assessor: user("assessor", "assessor@demo.test", "Jordan Rivera", "assessor"),
  writer: user("writer", "writer@demo.test", "Kai Thompson", "assessor"),
  manager: user("manager", "manager@demo.test", "Lee Chen", "manager"),
  director: user("director", "director@demo.test", "Pat Okafor", "director"),
  admin: user("admin", "glatif@tru.ca", "Ghazanfar Latif", "admin"),
} satisfies Record<string, DemoUser>;
