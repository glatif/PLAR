import { Badge } from "@/components/ui/badge";
import { CheckCircleFilled, ClockFilled, KeyFilled } from "@/components/ui/filled-icons";
import { formatDate } from "@/lib/format";

export type AccountStatus = { must_change_password: boolean; password_set_at: string | null; last_sign_in_at: string | null };

/** Whether a student has used their temporary password and chosen their own. */
export function accountLabel(a: AccountStatus) {
  if (!a.must_change_password) return { tone: "success" as const, text: a.password_set_at ? `Own password set ${formatDate(a.password_set_at)}` : "Own password set", hint: "Signed in and chose their own password." };
  if (a.last_sign_in_at) return { tone: "warning" as const, text: "Signed in, temporary password", hint: "Signed in but hasn't chosen their own password yet." };
  return { tone: "neutral" as const, text: "Not signed in yet", hint: "Hasn't used the temporary password yet." };
}

export function AccountBadge({ status }: { status: AccountStatus | null | undefined }) {
  if (!status) return null;
  const l = accountLabel(status);
  const icon = l.tone === "success" ? <CheckCircleFilled /> : l.tone === "warning" ? <KeyFilled /> : <ClockFilled />;
  return <span title={l.hint}><Badge tone={l.tone} icon={icon}>{l.text}</Badge></span>;
}
