import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// A small Markdown renderer for our own guides (trusted text from the repository): headings, paragraphs,
// nested lists, tables, rules, block quotes, `code`, **bold**, *italic* and links. No HTML is passed through.

export const slug = (t: string) => t.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

function inline(text: string, key = ""): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*(.+?)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s)]+)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<code key={k} className="rounded-[5px] bg-fill-1 px-1.5 py-0.5 font-mono text-[0.86em]">{m[1]}</code>);
    else if (m[2]) out.push(<strong key={k}>{inline(m[2], k)}</strong>);
    else if (m[3]) out.push(<em key={k}>{m[3]}</em>);
    else {
      const href = m[5] ?? m[6]!;
      const safe = /^(https?:|\/|#)/.test(href);
      out.push(safe ? <a key={k} href={href} className="font-medium text-accent-text underline-offset-2 hover:underline" {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>{m[4] ?? href}</a> : <span key={k}>{m[4] ?? href}</span>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Item = { text: string; kids: Item[]; ordered: boolean };
function list(lines: string[]): Item[] {
  const root: Item[] = [];
  const stack: { indent: number; items: Item[] }[] = [{ indent: -1, items: root }];
  for (const line of lines) {
    const m = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (!m) { const top = stack.at(-1)!.items.at(-1); if (top) top.text += ` ${line.trim()}`; continue; }
    const indent = m[1].length;
    while (stack.length > 1 && indent <= stack.at(-1)!.indent) stack.pop();
    const item = { text: m[3], kids: [], ordered: /\d/.test(m[2]) };
    stack.at(-1)!.items.push(item);
    stack.push({ indent, items: item.kids });
  }
  return root;
}
function List({ items, k }: { items: Item[]; k: string }) {
  const ordered = items[0]?.ordered;
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={cn("space-y-1.5 pl-6", ordered ? "list-decimal" : "list-disc", "marker:text-label-2")}>
      {items.map((it, i) => (
        <li key={i} className="pl-1 text-[15px] leading-[23px]">
          {inline(it.text, `${k}${i}`)}
          {it.kids.length ? <div className="mt-1.5"><List items={it.kids} k={`${k}${i}-`} /></div> : null}
        </li>
      ))}
    </Tag>
  );
}

export function headings(md: string) {
  return md.split("\n").filter((l) => /^## /.test(l)).map((l) => l.slice(3).trim());
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const k = String(i);
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) {
      const level = h[1].length;
      const cls = ["", "font-serif text-[30px] font-semibold leading-[36px] tracking-[-0.02em]", "mt-10 border-t border-separator pt-8 font-serif text-[24px] font-semibold leading-[30px] tracking-[-0.018em] first:mt-0 first:border-0 first:pt-0", "mt-7 text-[18px] font-semibold tracking-[-0.012em]", "mt-5 text-[15.5px] font-semibold"][level];
      const Tag = (["h1", "h1", "h2", "h3", "h4"] as const)[level];
      blocks.push(<Tag key={k} id={slug(h[2])} className={cn("scroll-mt-24", cls)}>{inline(h[2], k)}</Tag>);
      i++;
    } else if (/^---+\s*$/.test(line)) { i++; } // sections already have a rule above them
    else if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (lines[i]?.startsWith("|")) { if (!/^\|[\s:-]+\|/.test(lines[i]) || /[a-z]/i.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim())); i++; }
      const [head, ...body] = rows;
      blocks.push(
        <div key={k} className="relative -mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[520px] text-left text-[14px] leading-[20px]">
            <thead><tr className="border-b border-separator-strong text-[13px] text-label-2">{head.map((c, j) => <th key={j} className="py-2 pr-4 font-medium">{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
            <tbody>{body.map((r, j) => <tr key={j} className="border-b border-separator align-top last:border-b-0">{r.map((c, n) => <td key={n} className="py-2.5 pr-4">{inline(c, `${k}${j}-${n}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*]|\d+\.)\s/.test(line)) {
      const chunk: string[] = [];
      while (i < lines.length && lines[i].trim() && (/^\s*([-*]|\d+\.)\s/.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) chunk.push(lines[i++]);
      blocks.push(<List key={k} items={list(chunk)} k={k} />);
    } else if (line.startsWith(">")) {
      const chunk: string[] = [];
      while (lines[i]?.startsWith(">")) chunk.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(<blockquote key={k} className="border-l-2 border-tangerine-300 pl-4 text-[15px] leading-[23px] text-label-2">{inline(chunk.join(" "), k)}</blockquote>);
    } else {
      const chunk: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#|\||>|---|\s*([-*]|\d+\.)\s)/.test(lines[i])) chunk.push(lines[i++]);
      blocks.push(<p key={k} className="text-[15.5px] leading-[24px]">{inline(chunk.join(" "), k)}</p>);
    }
  }
  return <div className="space-y-4">{blocks}</div>;
}
