// One workspace per role: student, advisor (who also books interviews), assessor, PLAR Manager,
// PLAR Director and admin. Row-level security in the database decides what each person can see;
// this file only drives the workspace shell.

import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Calendar,
  ChartColumn,
  CircleCheck,
  ClipboardCheck,
  FileText,
  FlaskConical,
  Folder,
  House,
  Inbox,
  GraduationCap,
  KeyRound,
  LockKeyhole,
  ScanFace,
  MessageSquare,
  Mic,
  ShieldCheck,
  SlidersVertical,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import {
  type FilledIcon,
  AiSparkle,
  BookFilled,
  CalendarFilled,
  ChartFilled,
  CheckCircleFilled,
  ClipboardCheckFilled,
  FileFilled,
  FlaskFilled,
  GraduationFilled,
  FolderFilled,
  HomeFilled,
  IdCardFilled,
  InboxFilled,
  KeyFilled,
  LockFilled,
  MessageFilled,
  MicFilled,
  ShieldCheckFilled,
  SlidersFilled,
  UsersFilled,
  VideoFilled,
} from "@/components/ui/filled-icons";

/** One workspace per role. Advisors also book interviews (no separate coordinator role). */
export type RoleSlug = "student" | "advisor" | "assessor" | "manager" | "director" | "admin";

/** Navigation shows the outline icon at rest and swaps to the filled one when the item is selected. */
export type NavItem = { label: string; href: string; icon: LucideIcon; iconSelected: FilledIcon };

export type RoleConfig = {
  slug: RoleSlug;
  label: string;
  greeting: string;
  /** Colour of the role's white-glyph tile. */
  tile: string;
  nav: NavItem[];
};

const overview = (slug: RoleSlug): NavItem => ({ label: "Overview", href: `/workspace/${slug}`, icon: House, iconSelected: HomeFilled });
const item = (slug: RoleSlug, section: string, label: string, icon: LucideIcon, iconSelected: FilledIcon): NavItem => ({ label, href: `/workspace/${slug}/${section}`, icon, iconSelected });
const identityChecks: NavItem = { label: "Identity checks", href: "/testing", icon: ShieldCheck, iconSelected: ShieldCheckFilled };

export const roleConfigs: Record<RoleSlug, RoleConfig> = {
  student: {
    slug: "student",
    label: "Student",
    greeting: "Here's where your portfolio stands.",
    tile: "#F5761A",
    nav: [
      overview("student"),
      item("student", "readiness", "Getting ready", ClipboardCheck, ClipboardCheckFilled),
      item("student", "portfolio", "My portfolio", Folder, FolderFilled),
      item("student", "feedback", "Feedback", MessageSquare, MessageFilled),
      item("student", "interview", "Interview", Video, VideoFilled),
      item("student", "messages", "Messages", Inbox, InboxFilled),
      item("student", "result", "Result", CircleCheck, CheckCircleFilled),
    ],
  },
  advisor: {
    slug: "advisor",
    label: "Advisor",
    greeting: "Your caseload and interview bookings at a glance.",
    tile: "#5E5CE6",
    nav: [
      overview("advisor"),
      item("advisor", "cases", "Caseload", Users, UsersFilled),
      item("advisor", "bookings", "Interview bookings", Calendar, CalendarFilled),
      item("advisor", "library", "Comment library", BookOpen, BookFilled),
      identityChecks,
    ],
  },
  assessor: {
    slug: "assessor",
    label: "Assessor",
    greeting: "Your assessments and upcoming interviews.",
    tile: "#0F8C82",
    nav: [
      overview("assessor"),
      item("assessor", "cases", "Assignments", Folder, FolderFilled),
      item("assessor", "interviews", "Interviews", Video, VideoFilled),
      item("assessor", "reports", "Reports", FileText, FileFilled),
    ],
  },
  manager: {
    slug: "manager",
    label: "PLAR Manager",
    greeting: "Approvals, assessor assignments and reports to review.",
    tile: "#2F7FC1",
    nav: [
      overview("manager"),
      item("manager", "approvals", "Approvals", CircleCheck, CheckCircleFilled),
      item("manager", "assign", "Assign assessors", Users, UsersFilled),
      item("manager", "reports", "Reports to review", FileText, FileFilled),
      item("manager", "cases", "All cases", Folder, FolderFilled),
      item("manager", "workload", "Team workload", ClipboardCheck, ClipboardCheckFilled),
      item("manager", "concerns", "Concerns", MessageSquare, MessageFilled),
      item("manager", "insights", "Insights", ChartColumn, ChartFilled),
      identityChecks,
    ],
  },
  director: {
    slug: "director",
    label: "PLAR Director",
    greeting: "Credit decisions, appeals and oversight.",
    tile: "#9A3F7A",
    nav: [
      overview("director"),
      item("director", "decisions", "Credit decisions", CircleCheck, CheckCircleFilled),
      item("director", "concerns", "Concerns and appeals", MessageSquare, MessageFilled),
      item("director", "approvals", "Approvals", ClipboardCheck, ClipboardCheckFilled),
      item("director", "reports", "Reports", FileText, FileFilled),
      item("director", "cases", "All cases", Folder, FolderFilled),
      item("director", "workload", "Team workload", Users, UsersFilled),
      item("director", "insights", "Insights", ChartColumn, ChartFilled),
      identityChecks,
    ],
  },
  admin: {
    slug: "admin",
    label: "Admin",
    greeting: "People, roles and settings.",
    tile: "#48484A",
    nav: [
      overview("admin"),
      item("admin", "people", "People", Users, UsersFilled),
      item("admin", "roles", "Roles & access", KeyRound, KeyFilled),
      item("admin", "programs", "Programs & advisors", GraduationCap, GraduationFilled),
      item("admin", "cases", "Case status", Folder, FolderFilled),
      item("admin", "ai", "AI settings", Sparkles, AiSparkle),
      item("admin", "ai-activity", "AI activity", ChartColumn, ChartFilled),
      item("admin", "workflow", "Workflow", SlidersVertical, SlidersFilled),
      item("admin", "microsoft", "Microsoft sign-in", LockKeyhole, LockFilled),
      item("admin", "docs", "Documentation", BookOpen, BookFilled),
      item("admin", "testing", "Testing", FlaskConical, FlaskFilled),
      item("admin", "interview", "Interview lab", Mic, MicFilled),
      { label: "Test identity check", href: "/verify", icon: ScanFace, iconSelected: IdCardFilled },
      identityChecks,
    ],
  },
};

export const roleSlugs = Object.keys(roleConfigs) as RoleSlug[];

export function isRoleSlug(value: string): value is RoleSlug {
  return value in roleConfigs;
}
