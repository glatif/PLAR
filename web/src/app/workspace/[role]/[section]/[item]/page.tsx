import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CasePage } from "@/components/flow/views/case-page";
import { PortfolioItem } from "@/components/flow/views/student";
import { requireRole } from "@/lib/flow/guard";
import { isRoleSlug } from "@/lib/roles";

type Props = PageProps<"/workspace/[role]/[section]/[item]">;

// One case (staff), or one part of the student's own portfolio.
export default function ItemPage(props: Props) {
  return (
    <Suspense fallback={<div aria-hidden className="space-y-6"><div className="h-24 w-2/3 animate-pulse rounded-md bg-fill-1" /><div className="h-96 animate-pulse rounded-lg bg-fill-1" /></div>}>
      <Item {...props} />
    </Suspense>
  );
}

async function Item({ params, searchParams }: Props) {
  const [{ role, section, item }, query] = await Promise.all([params, searchParams]);
  if (!isRoleSlug(role)) notFound();
  const search = Object.fromEntries(Object.entries(query).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const viewer = await requireRole(role);
  if (role === "student" && section === "portfolio") return <PortfolioItem viewer={viewer} item={item} search={search} />;
  if (role !== "student" && role !== "admin" && section === "cases") return <CasePage viewer={viewer} role={role} reference={item} search={search} />;
  notFound();
}
