import "server-only";

import { redirect } from "next/navigation";
import { getViewer, type Viewer } from "@/lib/auth";
import type { RoleSlug } from "@/lib/roles";
import { aiAvailable } from "@/lib/ai/openrouter";
import type { FeatureKey } from "@/lib/ai/types";
import { createClient } from "@/lib/supabase/server";
import type { FullCase } from "@/lib/flow/case";
import type { Names } from "@/components/flow/ai-panel";

/** The signed-in person, or away: each workspace opens only for someone who holds that role. */
export async function requireRole(role: RoleSlug): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  if (!viewer.workspaces.includes(role)) redirect(viewer.workspaces[0] ? `/workspace/${viewer.workspaces[0]}` : "/sign-in");
  return viewer;
}

/** Which AI features are switched on right now. */
export async function aiOn(): Promise<(f: FeatureKey) => boolean> {
  if (!aiAvailable()) return () => false;
  const { data } = await (await createClient()).from("ai_settings").select("enabled, features").maybeSingle();
  const features = (data?.features ?? {}) as Record<string, boolean>;
  return (f) => Boolean(data?.enabled && features[f]);
}

export function names(c: FullCase, people: { user_id: string; name: string }[] = []): Names {
  return {
    criteria: { ...Object.fromEntries(c.criteria.map((k) => [k.code, c.pathway === "course" ? `${k.code} ${k.title}` : k.title])), ...Object.fromEntries(c.checklist.map((i) => [`check:${i.key}`, i.label])) },
    people: Object.fromEntries(people.map((p) => [p.user_id.slice(0, 8), p.name])),
  };
}

export const criterionLabel = (c: FullCase, id: string | null) => {
  const k = c.criteria.find((x) => x.id === id);
  return k ? (c.pathway === "course" ? `${k.code} ${k.title}` : k.title) : "General";
};
