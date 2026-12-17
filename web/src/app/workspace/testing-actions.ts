"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { StepState } from "@/app/workspace/flow-actions";

// Admin → Testing. The database functions check the admin role and that the case is a demo one; these
// actions add the files, which live in Storage: copied to portfolio/snapshots/<snapshot id>/<path> when a
// snapshot is saved, removed when a case is erased, and copied back when a snapshot is loaded.

type Db = Awaited<ReturnType<typeof createClient>>;
const BUCKET = "portfolio";
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function explain(error: { code?: string; message: string }) {
  return ["22023", "42501", "55000", "P0002"].includes(error.code ?? "") && !/permission denied|row-level security/.test(error.message) ? error.message : "That didn't work. Reload the page and try again.";
}

/** Every file stored under a folder (paths are <case>/<document>/<file>). */
async function listAll(db: Db, prefix: string, depth = 3): Promise<string[]> {
  const { data } = await db.storage.from(BUCKET).list(prefix, { limit: 1000 });
  const out: string[] = [];
  for (const e of data ?? []) {
    const path = `${prefix}/${e.name}`;
    if (e.id) out.push(path);
    else if (depth > 1) out.push(...(await listAll(db, path, depth - 1)));
  }
  return out;
}

/** Removes a case's files: the ones its documents name, anything else left in its folder, and any AI interview
 *  recordings (<case>/<attempt>/part-0001.webm in the interviews bucket). */
async function removeCaseFiles(db: Db, caseId: string) {
  const { data: named } = await db.rpc("admin_case_files", { p_case: caseId });
  const paths = [...new Set([...(named ?? []), ...(await listAll(db, caseId))])];
  for (let i = 0; i < paths.length; i += 100) await db.storage.from(BUCKET).remove(paths.slice(i, i + 100));
  const { data: attempts } = await db.storage.from("interviews").list(caseId, { limit: 100 });
  let parts = 0;
  for (const a of attempts ?? []) {
    const { data: files } = await db.storage.from("interviews").list(`${caseId}/${a.name}`, { limit: 1000 });
    const names = (files ?? []).map((f) => `${caseId}/${a.name}/${f.name}`);
    if (names.length) await db.storage.from("interviews").remove(names);
    parts += names.length;
  }
  return paths.length + parts;
}

/** Copies files one by one; a file that's no longer there (an old version) is skipped. */
async function copyFiles(db: Db, pairs: [string, string][]) {
  let copied = 0;
  for (const [from, to] of pairs) if (!(await db.storage.from(BUCKET).copy(from, to)).error) copied++;
  return copied;
}

export async function snapshotCase(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const { data: id, error } = await db.rpc("admin_snapshot_case", { p_case: s(f, "case"), p_label: s(f, "label") });
  if (error || !id) return { error: error ? explain(error) : "That didn't work." };
  const { data: files } = await db.rpc("admin_snapshot_files", { p_snapshot: id });
  const copied = await copyFiles(db, (files ?? []).map((p) => [p, `snapshots/${id}/${p}`]));
  refresh();
  return { ok: true, message: `Saved “${s(f, "label")}”${copied ? ` with ${plural(copied, "file")}` : ""}.` };
}

export async function eraseCase(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const caseId = s(f, "case");
  // Check first (admin, demo case), so no file goes before the database agrees.
  const { error: check } = await db.rpc("admin_case_files", { p_case: caseId });
  if (check) return { error: explain(check) };
  const removed = await removeCaseFiles(db, caseId);
  const { error } = await db.rpc("admin_erase_case", { p_case: caseId });
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true, message: `Erased the case${removed ? ` and ${plural(removed, "file")}` : ""}.` };
}

export async function restoreSnapshot(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const snap = s(f, "snapshot");
  const { data: replaces, error: check } = await db.rpc("admin_restore_replaces", { p_snapshot: snap });
  if (check) return { error: explain(check) };
  for (const c of replaces ?? []) await removeCaseFiles(db, c.id);
  const { error } = await db.rpc("admin_restore_snapshot", { p_snapshot: snap });
  if (error) return { error: explain(error) };
  const { data: files } = await db.rpc("admin_snapshot_files", { p_snapshot: snap });
  const copied = await copyFiles(db, (files ?? []).map((p) => [`snapshots/${snap}/${p}`, p]));
  refresh();
  const what = replaces?.length ? `Replaced ${replaces.map((c) => c.reference).join(", ")}` : "Loaded";
  return { ok: true, message: `${what}${copied ? `, with ${plural(copied, "file")}` : ""}. Sign in as the student or staff to see it.` };
}

export async function deleteSnapshot(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const snap = s(f, "snapshot");
  const { data: files, error } = await db.rpc("admin_delete_snapshot", { p_snapshot: snap });
  if (error) return { error: explain(error) };
  const copies = (files ?? []).map((p) => `snapshots/${snap}/${p}`);
  for (let i = 0; i < copies.length; i += 100) await db.storage.from(BUCKET).remove(copies.slice(i, i + 100));
  refresh();
  return { ok: true, message: "Snapshot deleted." };
}

/** Deletes a test student completely: the files of every case, the cases, then the account (so the email is free). */
export async function deleteStudent(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const { data: cases, error: check } = await db.rpc("admin_student_cases", { p_user: s(f, "person") });
  if (check) return { error: explain(check) };
  let removed = 0;
  for (const c of cases ?? []) removed += await removeCaseFiles(db, c);
  const { error } = await db.rpc("admin_delete_student", { p_user: s(f, "person") });
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true, message: `Deleted ${s(f, "label") || "the student"}${cases?.length ? `, ${plural(cases.length, "case")}` : ""}${removed ? ` and ${plural(removed, "file")}` : ""}. The email can be used again.` };
}

