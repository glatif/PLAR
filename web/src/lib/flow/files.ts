/** Which uploaded files the in-browser viewer can show (shared by server and client code). */
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export type ViewKind = "pdf" | "docx" | "image" | null;
export const viewKind = (mime: string | null | undefined): ViewKind =>
  mime === "application/pdf" ? "pdf" : mime === DOCX ? "docx" : mime === "image/png" || mime === "image/jpeg" ? "image" : null;
export const canView = (mime: string | null | undefined) => viewKind(mime) !== null;
