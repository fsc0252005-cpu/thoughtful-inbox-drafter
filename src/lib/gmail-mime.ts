// Pure helpers for reading Gmail API payloads and writing reply messages.
// No secrets and no network here, so this file is safe to test and import anywhere.

export interface GmailHeader {
  name?: string;
  value?: string;
}

export interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

export interface Address {
  name: string;
  email: string;
}

export function headerValue(headers: GmailHeader[] | undefined, name: string): string {
  const wanted = name.toLowerCase();
  const found = headers?.find((h) => h.name?.toLowerCase() === wanted);
  return found?.value ?? "";
}

export function parseAddress(raw: string): Address {
  const value = raw.trim();
  const match = /^(.*)<([^<>]+)>\s*$/.exec(value);
  if (match) {
    const name = (match[1] ?? "").trim().replace(/^"(.*)"$/, "$1").trim();
    const email = (match[2] ?? "").trim();
    return { name: name || email, email };
  }
  return { name: value, email: value };
}

export function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
};

export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findPart(part: GmailPart | undefined, mimeType: string): GmailPart | undefined {
  if (!part) return undefined;
  if (part.mimeType === mimeType && part.body?.data && !part.filename) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found) return found;
  }
  return undefined;
}

/** The readable text of a message: the plain part when there is one, otherwise the HTML part as text. */
export function extractBodyText(payload: GmailPart | undefined): string {
  const plain = findPart(payload, "text/plain");
  if (plain?.body?.data) return decodeBase64Url(plain.body.data).replace(/\r\n/g, "\n").trim();
  const html = findPart(payload, "text/html");
  if (html?.body?.data) return htmlToText(decodeBase64Url(html.body.data));
  return "";
}

export function replySubject(subject: string): string {
  const clean = subject.trim();
  if (!clean) return "Re:";
  return /^re:/i.test(clean) ? clean : `Re: ${clean}`;
}

const toBase64 = (s: string) =>
  btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));

const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ").trim();

// eslint-disable-next-line no-control-regex
const isAscii = (v: string) => /^[\x00-\x7F]*$/.test(v);

const encodeHeader = (v: string) => (isAscii(v) ? v : `=?UTF-8?B?${toBase64(v)}?=`);

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface ReplyInput {
  to: Address;
  subject: string;
  text: string;
  /** Message-ID header of the email being answered. */
  inReplyTo: string;
  /** References header of the email being answered. */
  references: string;
  boundary: string;
}

/** The reply as an RFC 2822 message (before base64url encoding). */
export function buildReplyMessage(input: ReplyInput): string {
  const email = oneLine(input.to.email);
  const name = oneLine(input.to.name);
  const to = name && name !== email ? `${encodeHeader(name.replace(/"/g, ""))} <${email}>` : email;
  const inReplyTo = oneLine(input.inReplyTo);
  const references = [oneLine(input.references), inReplyTo].filter(Boolean).join(" ");
  const text = input.text.replace(/\r?\n/g, "\r\n");
  const html = escapeHtml(input.text).replace(/\r?\n/g, "<br>\r\n");
  const lines = [
    `To: ${to}`,
    `Subject: ${encodeHeader(oneLine(replySubject(input.subject)))}`,
    ...(inReplyTo ? [`In-Reply-To: ${inReplyTo}`, `References: ${references}`] : []),
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${input.boundary}"`,
    "",
    `--${input.boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    text,
    `--${input.boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "",
    html,
    `--${input.boundary}--`,
  ];
  return lines.join("\r\n");
}

export function encodeRawMessage(message: string): string {
  return toBase64(message).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function buildBatchBody(paths: string[], boundary: string): string {
  const parts = paths.map(
    (path, i) =>
      `--${boundary}\r\nContent-Type: application/http\r\nContent-ID: <item-${i}>\r\n\r\nGET ${path}\r\n\r\n`,
  );
  return `${parts.join("")}--${boundary}--\r\n`;
}

export interface BatchPart {
  status: number;
  body: string;
}

/** Splits a Gmail multipart batch response into the status and body of each inner response. */
export function parseBatchResponse(contentType: string, text: string): BatchPart[] {
  if (!/multipart\/mixed/i.test(contentType)) {
    throw new Error("A resposta do Gmail não veio no formato esperado.");
  }
  const boundary = /boundary="?([^";]+)"?/i.exec(contentType)?.[1];
  if (!boundary) throw new Error("A resposta do Gmail não veio no formato esperado.");
  const results: BatchPart[] = [];
  for (const chunk of text.split(`--${boundary}`)) {
    const normalized = chunk.replace(/\r\n/g, "\n");
    const statusMatch = /^HTTP\/[\d.]+\s+(\d{3})/m.exec(normalized);
    if (!statusMatch) continue;
    const httpStart = normalized.indexOf(statusMatch[0]);
    const bodyStart = normalized.indexOf("\n\n", httpStart);
    results.push({
      status: Number(statusMatch[1]),
      body: bodyStart === -1 ? "" : normalized.slice(bodyStart + 2).trim(),
    });
  }
  return results;
}
