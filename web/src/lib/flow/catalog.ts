import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export type Catalog = {
  programs: { code: string; name: string }[];
  courses: { code: string; title: string; credits: number; level: "lower" | "upper" }[];
  /** Program code → the course codes it offers. A program with no list offers every course. */
  offered: Record<string, string[]>;
};

/** Programs and courses for the request forms (TRU's public pages, to be reviewed by the PLAR office). */
export async function loadCatalog(db: Db): Promise<Catalog> {
  const [{ data: programs }, { data: courses }, { data: links }] = await Promise.all([
    db.from("programs").select("id, code, name").order("name"),
    db.from("courses").select("id, code, title, credits, level").order("code"),
    db.from("program_courses").select("program_id, course_id"),
  ]);
  const programCode = new Map((programs ?? []).map((p) => [p.id, p.code]));
  const courseCode = new Map((courses ?? []).map((k) => [k.id, k.code]));
  const offered: Record<string, string[]> = {};
  for (const l of links ?? []) {
    const p = programCode.get(l.program_id);
    const k = courseCode.get(l.course_id);
    if (p && k) (offered[p] ??= []).push(k);
  }
  return {
    programs: (programs ?? []).map(({ code, name }) => ({ code, name })),
    courses: (courses ?? []).map(({ code, title, credits, level }) => ({ code, title, credits, level })),
    offered,
  };
}
