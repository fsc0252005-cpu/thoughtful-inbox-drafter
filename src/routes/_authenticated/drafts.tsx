import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCheck, PenLine } from "lucide-react";

import { PageError, PageNotFound, PageSkeleton } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { draftsQuery } from "@/lib/desk.queries";
import { formatWhen } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/drafts")({
  loader: ({ context }) => context.queryClient.ensureQueryData(draftsQuery),
  head: () => ({
    meta: [
      { title: "Rascunhos — Reply Desk" },
      { name: "description", content: "As respostas que você já preparou." },
      { property: "og:title", content: "Rascunhos — Reply Desk" },
      { property: "og:description", content: "As respostas que você já preparou." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  pendingComponent: PageSkeleton,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  component: DraftsPage,
});

function DraftsPage() {
  const { data: drafts } = useSuspenseQuery(draftsQuery);
  const pending = drafts.filter((d) => d.status === "pending").length;

  return (
    <div>
      <h1 className="text-2xl font-semibold">Rascunhos</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {drafts.length === 0
          ? "As respostas que você preparar aparecem aqui."
          : pending === 0
            ? "Tudo revisado e guardado no Gmail."
            : pending === 1
              ? "1 resposta esperando a sua revisão."
              : `${pending} respostas esperando a sua revisão.`}
      </p>

      {drafts.length === 0 ? (
        <div className="mt-5 rounded-xl border bg-card p-8 text-center">
          <h2 className="text-lg font-semibold">Nenhum rascunho ainda</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Abra um e-mail na caixa de entrada e peça uma resposta à IA.
          </p>
          <Button asChild className="mt-4">
            <Link to="/inbox">Ir para a caixa de entrada</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-5 divide-y overflow-hidden rounded-xl border bg-card shadow-paper">
          {drafts.map((draft) => (
            <li key={draft.messageId}>
              <Link
                to="/inbox/$messageId"
                params={{ messageId: draft.messageId }}
                className="block px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-hidden"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                  <span className="truncate text-sm text-foreground/80">
                    Para {draft.fromName || draft.fromEmail}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatWhen(draft.updatedAt)}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-sm font-semibold">{draft.subject}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{draft.body}</p>
                {draft.status === "in_gmail" ? (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                    <CheckCheck className="size-3" aria-hidden="true" />
                    Nos rascunhos do Gmail
                  </span>
                ) : (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-highlight-soft px-2 py-0.5 text-xs font-medium text-highlight-foreground">
                    <PenLine className="size-3" aria-hidden="true" />
                    Para revisar
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
