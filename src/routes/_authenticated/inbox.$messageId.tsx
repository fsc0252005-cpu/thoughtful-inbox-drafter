import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCheck, ExternalLink, Loader2, Send, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { GmailNotice } from "@/components/GmailNotice";
import { PageError, PageNotFound, PageSkeleton } from "@/components/PageStates";
import { TonePicker } from "@/components/TonePicker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  discardDraft,
  generateReply,
  saveDraftText,
  sendToGmailDrafts,
  type DraftDTO,
} from "@/lib/desk.functions";
import { draftsQuery, emailQuery, preferencesQuery } from "@/lib/desk.queries";
import { formatFull } from "@/lib/format";
import { TONES, type ToneId } from "@/lib/tones";

export const Route = createFileRoute("/_authenticated/inbox/$messageId")({
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(emailQuery(params.messageId)),
      context.queryClient.ensureQueryData(preferencesQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Responder e-mail — Reply Desk" },
      { name: "description", content: "Leia o e-mail e revise a resposta escrita pela IA." },
      { property: "og:title", content: "Responder e-mail — Reply Desk" },
      { property: "og:description", content: "Leia o e-mail e revise a resposta escrita pela IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  pendingComponent: PageSkeleton,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  component: EmailPage,
});

function asTone(value: string): ToneId {
  return TONES.find((t) => t.id === value)?.id ?? "cordial";
}

function BackLink() {
  return (
    <Link
      to="/inbox"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Caixa de entrada
    </Link>
  );
}

function EmailPage() {
  const { messageId } = Route.useParams();
  const query = useSuspenseQuery(emailQuery(messageId));
  const { gmail, email, draft } = query.data;

  if (gmail !== "ready") {
    return (
      <div className="space-y-4">
        <BackLink />
        <GmailNotice
          state={gmail}
          {...(gmail === "error" ? { onRetry: () => void query.refetch() } : {})}
        />
        {draft ? (
          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Rascunho guardado</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Para {draft.fromName || draft.fromEmail} · {draft.subject}
            </p>
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap">{draft.body}</p>
          </section>
        ) : null}
      </div>
    );
  }

  if (!email) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div className="rounded-xl border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold">Este e-mail não está mais no Gmail</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ele pode ter sido apagado ou movido.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <BackLink />
      <EmailCard
        subject={email.subject}
        from={`${email.from.name}${email.from.name !== email.from.email ? ` <${email.from.email}>` : ""}`}
        receivedAt={email.receivedAt}
        body={email.body}
      />
      <ReplyEditor key={messageId} messageId={messageId} draft={draft} />
    </div>
  );
}

function EmailCard(props: { subject: string; from: string; receivedAt: string | null; body: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = props.body.length > 900;
  return (
    <article className="rounded-xl border bg-card p-5 shadow-paper">
      <h1 className="text-xl leading-snug font-semibold break-words">{props.subject}</h1>
      <p className="mt-2 text-sm break-words text-foreground/80">{props.from}</p>
      <p className="text-xs text-muted-foreground">{formatFull(props.receivedAt)}</p>
      <div
        className={`mt-4 border-t pt-4 text-sm leading-relaxed break-words whitespace-pre-wrap ${
          long && !expanded ? "max-h-64 overflow-hidden" : ""
        }`}
      >
        {props.body || "Este e-mail não tem texto."}
      </div>
      {long ? (
        <Button
          variant="link"
          size="sm"
          className="mt-1 h-auto px-0"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Mostrar menos" : "Mostrar o e-mail inteiro"}
        </Button>
      ) : null}
    </article>
  );
}

function ReplyEditor({ messageId, draft }: { messageId: string; draft: DraftDTO | null }) {
  const { data: prefs } = useSuspenseQuery(preferencesQuery);
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();

  const [tone, setTone] = useState<ToneId>(asTone(draft?.tone ?? prefs.defaultTone));
  const [instructions, setInstructions] = useState(draft?.instructions ?? "");
  const [body, setBody] = useState(draft?.body ?? "");
  const [saved, setSaved] = useState<DraftDTO | null>(draft);

  const dirty = body.trim() !== (saved?.body ?? "").trim();
  const hasText = body.trim().length > 0;

  async function refreshLists() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["email", messageId] }),
      queryClient.invalidateQueries({ queryKey: draftsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: ["inbox"] }),
    ]);
  }

  function applyResult(
    result: { ok: true; draft: DraftDTO } | { ok: false; message: string },
    successMessage: string,
  ) {
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setSaved(result.draft);
    setBody(result.draft.body);
    toast.success(successMessage);
    void refreshLists();
  }

  const failed = () => toast.error("Algo deu errado. Tente de novo.");

  const generateFn = useServerFn(generateReply);
  const generate = useMutation({
    mutationFn: () => generateFn({ data: { messageId, tone, instructions } }),
    onSuccess: (result) => applyResult(result, "Rascunho pronto para a sua revisão."),
    onError: failed,
  });

  const saveFn = useServerFn(saveDraftText);
  const save = useMutation({
    mutationFn: () => saveFn({ data: { messageId, body } }),
    onSuccess: (result) => applyResult(result, "Alterações salvas."),
    onError: failed,
  });

  const sendFn = useServerFn(sendToGmailDrafts);
  const send = useMutation({
    mutationFn: () => sendFn({ data: { messageId, body } }),
    onSuccess: (result) => applyResult(result, "Guardado nos rascunhos do Gmail."),
    onError: failed,
  });

  const discardFn = useServerFn(discardDraft);
  const discard = useMutation({
    mutationFn: () => discardFn({ data: { messageId } }),
    onSuccess: async () => {
      toast.success("Rascunho descartado.");
      await refreshLists();
      await navigate({ to: "/inbox" });
    },
    onError: failed,
  });

  const busy = generate.isPending || save.isPending || send.isPending || discard.isPending;
  const inGmail = saved?.status === "in_gmail" && !dirty;
  const sentBefore = saved?.status === "in_gmail";

  const generateButton = (onClick?: () => void) => (
    <Button
      type="button"
      variant={hasText ? "outline" : "default"}
      disabled={busy}
      {...(onClick ? { onClick } : {})}
    >
      {generate.isPending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <Sparkles aria-hidden="true" />
      )}
      {generate.isPending ? "Escrevendo…" : hasText ? "Escrever de novo" : "Escrever com IA"}
    </Button>
  );

  return (
    <section className="rounded-xl border border-primary/20 bg-card p-5 shadow-paper" aria-labelledby="reply-title">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 id="reply-title" className="text-lg font-semibold">
          Sua resposta
        </h2>
        {inGmail ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
            <CheckCheck className="size-3.5" aria-hidden="true" />
            Nos rascunhos do Gmail
          </span>
        ) : dirty && hasText ? (
          <span className="rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-medium text-highlight-foreground">
            Alterações não salvas
          </span>
        ) : saved ? (
          <span className="rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-medium text-highlight-foreground">
            Para revisar
          </span>
        ) : null}
      </div>

      <div className="mt-4">
        <Label>Tom</Label>
        <div className="mt-2">
          <TonePicker value={tone} onChange={setTone} disabled={busy} />
        </div>
      </div>

      <div className="mt-4">
        <Label htmlFor="instructions">O que você quer dizer? (opcional)</Label>
        <Input
          id="instructions"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          maxLength={2000}
          disabled={busy}
          placeholder="Ex.: aceitar a reunião, mas só depois das 14h"
          className="mt-2 bg-background"
        />
      </div>

      <div className="mt-4">
        {hasText ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>{generateButton()}</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Escrever a resposta de novo?</AlertDialogTitle>
                <AlertDialogDescription>
                  O texto atual será trocado por uma nova versão da IA.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Manter o texto</AlertDialogCancel>
                <AlertDialogAction onClick={() => generate.mutate()}>
                  Escrever de novo
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          generateButton(() => generate.mutate())
        )}
      </div>

      <div className="mt-5">
        <Label htmlFor="reply-body">Texto da resposta</Label>
        <Textarea
          id="reply-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={12}
          maxLength={50000}
          disabled={generate.isPending}
          placeholder="Peça à IA para escrever ou digite a sua resposta aqui."
          className="mt-2 bg-background text-[15px] leading-relaxed"
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Trechos entre [colchetes] são informações que só você sabe. Nada é enviado ao destinatário
          por aqui: o texto vai para os rascunhos do Gmail e você envia de lá.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !hasText || inGmail} onClick={() => send.mutate()}>
          {send.isPending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Send aria-hidden="true" />
          )}
          {send.isPending
            ? "Guardando…"
            : sentBefore
              ? "Atualizar no Gmail"
              : "Mandar para os rascunhos do Gmail"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !hasText || !dirty}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Salvando…" : "Salvar alterações"}
        </Button>
        {inGmail ? (
          <Button asChild variant="outline">
            <a href="https://mail.google.com/mail/#drafts" target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" />
              Abrir no Gmail
            </a>
          </Button>
        ) : null}
        {saved ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" disabled={busy} className="text-destructive">
                <Trash2 aria-hidden="true" />
                Descartar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Descartar este rascunho?</AlertDialogTitle>
                <AlertDialogDescription>
                  Ele some daqui. Se já estiver nos rascunhos do Gmail, a cópia de lá continua
                  guardada.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Manter</AlertDialogCancel>
                <AlertDialogAction onClick={() => discard.mutate()}>Descartar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    </section>
  );
}
