import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  GmailError,
  getEmail,
  getGmailAddress,
  gmailIsLinked,
  listInbox,
  saveReplyAsGmailDraft,
  type FullEmail,
} from "./gmail.server";
import { isAppOwner, requireAppOwner } from "./owner.server";
import { DraftingError, writeReply } from "./reply-ai.server";
import { TONE_IDS } from "./tones";

export type GmailState = "ready" | "not_connected" | "needs_access" | "error";

export interface DraftDTO {
  messageId: string;
  threadId: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  receivedAt: string | null;
  body: string;
  tone: string;
  instructions: string;
  status: "pending" | "in_gmail";
  updatedAt: string;
}

const DRAFT_COLUMNS =
  "gmail_message_id, gmail_thread_id, from_name, from_email, subject, snippet, received_at, body, tone, instructions, status, gmail_draft_id, updated_at";

interface DraftRow {
  gmail_message_id: string;
  gmail_thread_id: string;
  from_name: string;
  from_email: string;
  subject: string;
  snippet: string;
  received_at: string | null;
  body: string;
  tone: string;
  instructions: string;
  status: string;
  gmail_draft_id: string | null;
  updated_at: string;
}

function toDraft(row: DraftRow): DraftDTO {
  return {
    messageId: row.gmail_message_id,
    threadId: row.gmail_thread_id,
    fromName: row.from_name,
    fromEmail: row.from_email,
    subject: row.subject,
    snippet: row.snippet,
    receivedAt: row.received_at,
    body: row.body,
    tone: row.tone,
    instructions: row.instructions,
    status: row.status === "in_gmail" ? "in_gmail" : "pending",
    updatedAt: row.updated_at,
  };
}

function gmailState(error: unknown): GmailState {
  if (error instanceof GmailError) {
    return error.problem === "failed" ? "error" : error.problem;
  }
  throw error;
}

function gmailMessage(error: unknown): string {
  if (error instanceof GmailError) {
    if (error.problem === "not_connected") return "O Gmail ainda não está conectado a este app.";
    if (error.problem === "needs_access") {
      return "O acesso ao Gmail precisa ser renovado ou não inclui a permissão necessária.";
    }
    return "O Gmail não respondeu como esperado. Tente de novo em instantes.";
  }
  throw error;
}

const messageIdSchema = z.string().min(1).max(200).regex(/^[A-Za-z0-9_-]+$/);

export const getDeskStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const isOwner = await isAppOwner(context.userId);
    if (!isOwner) return { isOwner, gmail: "not_connected" as GmailState, address: "" };
    if (!gmailIsLinked()) return { isOwner, gmail: "not_connected" as GmailState, address: "" };
    try {
      return { isOwner, gmail: "ready" as GmailState, address: await getGmailAddress() };
    } catch (error) {
      return { isOwner, gmail: gmailState(error), address: "" };
    }
  });

const FILTER_QUERIES = {
  principal: "category:primary -from:me",
  nao_lidos: "is:unread -from:me",
  todos: "",
} as const;

export const listInboxEmails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        filter: z.enum(["principal", "nao_lidos", "todos"]),
        search: z.string().max(200),
        pageToken: z.string().max(500).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireAppOwner(context.userId);
    try {
      const query = [FILTER_QUERIES[data.filter], data.search.trim()].filter(Boolean).join(" ");
      const page = await listInbox(query, data.pageToken);
      const ids = page.items.map((i) => i.id);
      const statuses = new Map<string, string>();
      if (ids.length > 0) {
        const { data: rows, error } = await context.supabase
          .from("reply_drafts")
          .select("gmail_message_id, status")
          .in("gmail_message_id", ids);
        if (error) throw new Error(`Draft lookup failed: ${error.message}`);
        for (const row of rows) statuses.set(row.gmail_message_id, row.status);
      }
      return {
        gmail: "ready" as GmailState,
        items: page.items.map((item) => ({
          ...item,
          draftStatus: (statuses.get(item.id) ?? null) as "pending" | "in_gmail" | null,
        })),
        nextPageToken: page.nextPageToken,
      };
    } catch (error) {
      return { gmail: gmailState(error), items: [], nextPageToken: null };
    }
  });

function publicEmail(email: FullEmail) {
  return {
    id: email.id,
    threadId: email.threadId,
    from: email.from,
    to: email.to,
    subject: email.subject,
    receivedAt: email.receivedAt,
    body: email.body,
  };
}

export const getEmailWithDraft = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ messageId: messageIdSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await requireAppOwner(context.userId);
    const { data: row, error } = await context.supabase
      .from("reply_drafts")
      .select(DRAFT_COLUMNS)
      .eq("gmail_message_id", data.messageId)
      .maybeSingle();
    if (error) throw new Error(`Draft lookup failed: ${error.message}`);
    const draft = row ? toDraft(row) : null;
    try {
      const email = await getEmail(data.messageId);
      return { gmail: "ready" as GmailState, email: email ? publicEmail(email) : null, draft };
    } catch (err) {
      return { gmail: gmailState(err), email: null, draft };
    }
  });


async function upsertDraft(
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >,
  userId: string,
  email: FullEmail,
  fields: {
    body: string;
    status: "pending" | "in_gmail";
    tone?: string;
    instructions?: string;
    gmail_draft_id?: string;
  },
): Promise<DraftDTO> {
  const { data, error } = await supabase
    .from("reply_drafts")
    .upsert(
      {
        user_id: userId,
        gmail_message_id: email.id,
        gmail_thread_id: email.threadId,
        from_name: email.from.name,
        from_email: email.from.email,
        subject: email.subject,
        snippet: email.snippet,
        received_at: email.receivedAt,
        updated_at: new Date().toISOString(),
        ...fields,
      },
      { onConflict: "user_id,gmail_message_id" },
    )
    .select(DRAFT_COLUMNS)
    .single();
  if (error) throw new Error(`Draft save failed: ${error.message}`);
  return toDraft(data);
}

type ActionResult = { ok: true; draft: DraftDTO } | { ok: false; message: string };

function actionFailure(error: unknown): ActionResult {
  if (error instanceof DraftingError) return { ok: false, message: error.message };
  return { ok: false, message: gmailMessage(error) };
}

const EMAIL_GONE = "Este e-mail não está mais no Gmail.";

export const generateReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        messageId: messageIdSchema,
        tone: z.enum(TONE_IDS),
        instructions: z.string().max(2000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<ActionResult> => {
    await requireAppOwner(context.userId);
    try {
      const [email, ownerAddress, prefs] = await Promise.all([
        getEmail(data.messageId),
        getGmailAddress(),
        context.supabase.from("writing_preferences").select("writing_notes, signature").maybeSingle(),
      ]);
      if (!email) return { ok: false, message: EMAIL_GONE };
      if (prefs.error) throw new Error(`Preferences lookup failed: ${prefs.error.message}`);
      const reply = await writeReply({
        email,
        ownerAddress,
        tone: data.tone,
        instructions: data.instructions.trim(),
        writingNotes: prefs.data?.writing_notes ?? "",
      });
      const signature = prefs.data?.signature.trim() ?? "";
      const draft = await upsertDraft(context.supabase, context.userId, email, {
        body: signature ? `${reply}\n\n${signature}` : reply,
        status: "pending",
        tone: data.tone,
        instructions: data.instructions.trim(),
      });
      return { ok: true, draft };
    } catch (error) {
      return actionFailure(error);
    }
  });

const draftBodySchema = z.object({
  messageId: messageIdSchema,
  body: z.string().trim().min(1).max(50000),
});

export const saveDraftText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => draftBodySchema.parse(d))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    await requireAppOwner(context.userId);
    try {
      const email = await getEmail(data.messageId);
      if (!email) return { ok: false, message: EMAIL_GONE };
      const draft = await upsertDraft(context.supabase, context.userId, email, {
        body: data.body,
        status: "pending",
      });
      return { ok: true, draft };
    } catch (error) {
      return actionFailure(error);
    }
  });

export const sendToGmailDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => draftBodySchema.parse(d))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    await requireAppOwner(context.userId);
    try {
      const email = await getEmail(data.messageId);
      if (!email) return { ok: false, message: EMAIL_GONE };
      const { data: existing, error } = await context.supabase
        .from("reply_drafts")
        .select("gmail_draft_id")
        .eq("gmail_message_id", data.messageId)
        .maybeSingle();
      if (error) throw new Error(`Draft lookup failed: ${error.message}`);
      const gmailDraftId = await saveReplyAsGmailDraft(
        email,
        data.body,
        existing?.gmail_draft_id ?? null,
      );
      const draft = await upsertDraft(context.supabase, context.userId, email, {
        body: data.body,
        status: "in_gmail",
        gmail_draft_id: gmailDraftId,
      });
      return { ok: true, draft };
    } catch (error) {
      return actionFailure(error);
    }
  });

export const discardDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ messageId: messageIdSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await requireAppOwner(context.userId);
    const { error } = await context.supabase
      .from("reply_drafts")
      .delete()
      .eq("gmail_message_id", data.messageId);
    if (error) throw new Error(`Draft delete failed: ${error.message}`);
    return { ok: true };
  });

export const listDrafts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAppOwner(context.userId);
    const { data, error } = await context.supabase
      .from("reply_drafts")
      .select(DRAFT_COLUMNS)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(200);
    if (error) throw new Error(`Draft list failed: ${error.message}`);
    return data.map(toDraft);
  });

export const getPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAppOwner(context.userId);
    const { data, error } = await context.supabase
      .from("writing_preferences")
      .select("default_tone, writing_notes, signature")
      .maybeSingle();
    if (error) throw new Error(`Preferences lookup failed: ${error.message}`);
    return {
      defaultTone: data?.default_tone ?? "cordial",
      writingNotes: data?.writing_notes ?? "",
      signature: data?.signature ?? "",
    };
  });

export const savePreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        defaultTone: z.enum(TONE_IDS),
        writingNotes: z.string().max(4000),
        signature: z.string().max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireAppOwner(context.userId);
    const { error } = await context.supabase.from("writing_preferences").upsert(
      {
        user_id: context.userId,
        default_tone: data.defaultTone,
        writing_notes: data.writingNotes.trim(),
        signature: data.signature.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(`Preferences save failed: ${error.message}`);
    return { ok: true };
  });
