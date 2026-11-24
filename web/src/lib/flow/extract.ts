import "server-only";

// Reads the text out of an uploaded Word, PDF or text file, so it can be read in the app and checked.
export const ACCEPTED: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
  "image/png": "png",
  "image/jpeg": "jpg",
};
export const MAX_BYTES = 20 * 1024 * 1024;

/** The real type from the first bytes, whatever the browser said. */
export function sniff(data: Buffer, said: string): string | null {
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]))) return said.includes("wordprocessingml") ? said : null;
  if (data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if ((said === "text/plain" || said === "text/markdown") && !data.subarray(0, 4096).includes(0)) return said;
  return null;
}

export async function extractText(data: Buffer, mime: string): Promise<string> {
  try {
    if (mime === "application/pdf") {
      const { extractText: pdf } = await import("unpdf");
      const { text } = await pdf(new Uint8Array(data), { mergePages: true });
      return String(text).replace(/[ \t]+\n/g, "\n").trim().slice(0, 200_000);
    }
    if (mime.includes("wordprocessingml")) {
      const mammoth = (await import("mammoth")).default;
      const { value } = await mammoth.convertToHtml({ buffer: data });
      return value
        .replace(/<h([1-3])[^>]*>/g, (_, l: string) => `\n\n${"#".repeat(Number(l))} `)
        .replace(/<li[^>]*>/g, "\n- ")
        .replace(/<\/?(strong|b)>/g, "**")
        .replace(/<\/(p|h[1-6]|ul|ol|tr)>/g, "\n\n")
        .replace(/<br\s*\/?>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 200_000);
    }
    if (mime.startsWith("text/")) return data.toString("utf8").trim().slice(0, 200_000);
  } catch (e) {
    console.error("Text extraction failed", e instanceof Error ? e.message : e);
  }
  return "";
}
