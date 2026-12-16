import {
  buildBatchBody,
  buildReplyMessage,
  encodeRawMessage,
  extractBodyText,
  headerValue,
  parseAddress,
  parseBatchResponse,
  type Address,
  type GmailMessage,
} from "./gmail-mime";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";
const BATCH_GATEWAY_URL = "https://connector-gateway.lovable.dev/google_mail/batch/gmail/v1";

export type GmailProblem = "not_connected" | "needs_access" | "failed";

export class GmailError extends Error {
  readonly problem: GmailProblem;
  readonly status: number;
  constructor(problem: GmailProblem, status: number, message: string) {
    super(message);
    this.problem = problem;
    this.status = status;
  }
}

export function gmailIsLinked(): boolean {
  return Boolean(process.env["GOOGLE_MAIL_API_KEY"] && process.env["LOVABLE_API_KEY"]);
}

function authHeaders(): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_MAIL_API_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new GmailError("not_connected", 0, "Gmail is not connected to this project");
  }
  return { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey };
}

async function fail(res: Response): Promise<never> {
  const body = await res.text();
  console.error(`Gmail request failed [${res.status}]: ${body}`);
  if (res.status === 401 || (res.status === 403 && /scope|insufficient/i.test(body))) {
    throw new GmailError("needs_access", res.status, body);
  }
  throw new GmailError("failed", res.status, body);
}

async function gmailJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as T;
}

export async function getGmailAddress(): Promise<string> {
  const profile = await gmailJson<{ emailAddress?: string }>("/users/me/profile");
  return profile.emailAddress ?? "";
}

export interface InboxItem {
  id: string;
  threadId: string;
  from: Address;
  subject: string;
  snippet: string;
  receivedAt: string | null;
  unread: boolean;
}

function toInboxItem(message: GmailMessage): InboxItem | null {
  if (!message.id || !message.threadId) return null;
  const headers = message.payload?.headers;
  const millis = Number(message.internalDate);
  return {
    id: message.id,
    threadId: message.threadId,
    from: parseAddress(headerValue(headers, "From")),
    subject: headerValue(headers, "Subject") || "(sem assunto)",
    snippet: decodeSnippet(message.snippet ?? ""),
    receivedAt: Number.isFinite(millis) && millis > 0 ? new Date(millis).toISOString() : null,
    unread: message.labelIds?.includes("UNREAD") ?? false,
  };
}

function decodeSnippet(snippet: string): string {
  return snippet
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const PAGE_SIZE = 20;

export async function listInbox(query: string, pageToken: string | null) {
  const params = new URLSearchParams({ maxResults: String(PAGE_SIZE), labelIds: "INBOX" });
  if (query) params.set("q", query);
  if (pageToken) params.set("pageToken", pageToken);
  const list = await gmailJson<{ messages?: { id: string }[]; nextPageToken?: string }>(
    `/users/me/messages?${params.toString()}`,
  );
  const ids = (list.messages ?? []).map((m) => m.id);
  if (ids.length === 0) return { items: [] as InboxItem[], nextPageToken: null };

  const boundary = `batch_${crypto.randomUUID()}`;
  const paths = ids.map(
    (id) =>
      `/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
  );
  const res = await fetch(BATCH_GATEWAY_URL, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": `multipart/mixed; boundary=${boundary}` },
    body: buildBatchBody(paths, boundary),
  });
  if (!res.ok) return fail(res);
  const parts = parseBatchResponse(res.headers.get("content-type") ?? "", await res.text());

  const byId = new Map<string, InboxItem>();
  for (const part of parts) {
    if (part.status < 200 || part.status >= 300) {
      console.error(`Gmail batch part failed [${part.status}]: ${part.body}`);
      continue;
    }
    const item = toInboxItem(JSON.parse(part.body) as GmailMessage);
    if (item) byId.set(item.id, item);
  }
  if (byId.size === 0) {
    throw new GmailError("failed", 502, "No message in the batch could be read");
  }
  const items = ids.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  return { items, nextPageToken: list.nextPageToken ?? null };
}

export interface FullEmail extends InboxItem {
  to: string;
  replyTo: Address;
  body: string;
  messageIdHeader: string;
  references: string;
}

export async function getEmail(id: string): Promise<FullEmail | null> {
  const res = await fetch(`${GATEWAY_URL}/users/me/messages/${encodeURIComponent(id)}?format=full`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const message = (await res.json()) as GmailMessage;
  const item = toInboxItem(message);
  if (!item) return null;
  const headers = message.payload?.headers;
  const replyToRaw = headerValue(headers, "Reply-To");
  return {
    ...item,
    to: headerValue(headers, "To"),
    replyTo: replyToRaw ? parseAddress(replyToRaw) : item.from,
    body: extractBodyText(message.payload) || item.snippet,
    messageIdHeader: headerValue(headers, "Message-ID"),
    references: headerValue(headers, "References"),
  };
}

/** Saves the reply in the Gmail Drafts folder, inside the original conversation. Never sends it. */
export async function saveReplyAsGmailDraft(
  email: FullEmail,
  text: string,
  existingDraftId: string | null,
): Promise<string> {
  const raw = encodeRawMessage(
    buildReplyMessage({
      to: email.replyTo,
      subject: email.subject,
      text,
      inReplyTo: email.messageIdHeader,
      references: email.references,
      boundary: `reply_${crypto.randomUUID()}`,
    }),
  );
  const body = JSON.stringify({ message: { raw, threadId: email.threadId } });
  if (existingDraftId) {
    const res = await fetch(`${GATEWAY_URL}/users/me/drafts/${encodeURIComponent(existingDraftId)}`, {
      method: "PUT",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body,
    });
    if (res.ok) return ((await res.json()) as { id: string }).id;
    // The draft was sent or deleted in Gmail: fall through and create a new one.
    if (res.status !== 404) return fail(res);
  }
  const created = await gmailJson<{ id: string }>("/users/me/drafts", { method: "POST", body });
  return created.id;
}
