import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCheck, PenLine, Search, X } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { GmailNotice } from "@/components/GmailNotice";
import { PageError, PageNotFound, PageSkeleton } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inboxQuery, type InboxFilter } from "@/lib/desk.queries";
import { formatWhen } from "@/lib/format";

const FILTERS: { id: InboxFilter; label: string }[] = [
  { id: "principal", label: "Principal" },
  { id: "nao_lidos", label: "Não lidos" },
  { id: "todos", label: "Todos" },
];

function asFilter(value: string | undefined): InboxFilter {
  return FILTERS.find((f) => f.id === value)?.id ?? "principal";
}

export const Route = createFileRoute("/_authenticated/inbox/")({
  validateSearch: z.object({ f: z.string().optional(), q: z.string().optional() }),
  loaderDeps: ({ search }) => ({ f: search.f, q: search.q }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureInfiniteQueryData(inboxQuery(asFilter(deps.f), deps.q ?? "")),
  head: () => ({
    meta: [
      { title: "Caixa de entrada — Reply Desk" },
      { name: "description", content: "Escolha um e-mail para escrever a resposta." },
      { property: "og:title", content: "Caixa de entrada — Reply Desk" },
      { property: "og:description", content: "Escolha um e-mail para escrever a resposta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  pendingComponent: PageSkeleton,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  component: InboxPage,
});

function InboxPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter = asFilter(search.f);
  const text = search.q ?? "";
  const [draftText, setDraftText] = useState(text);
  const query = useSuspenseInfiniteQuery(inboxQuery(filter, text));
  const first = query.data.pages[0];
  const gmail = first?.gmail ?? "error";
  const items = query.data.pages.flatMap((p) => p.items);

  return (
    <div>
      <h1 className="text-2xl font-semibold">Caixa de entrada</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Toque em um e-mail para escrever a resposta.
      </p>

      <form
        className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const q = draftText.trim();
          void navigate({ to: ".", search: (prev) => ({ ...prev, q: q || undefined }) });
        }}
      >
        <div className="relative min-w-0">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Buscar por remetente ou assunto"
            aria-label="Buscar e-mails"
            className="bg-card pl-9"
          />
        </div>
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            to="."
            from={Route.fullPath}
            search={(prev) => ({ ...prev, f: f.id })}
            aria-current={f.id === filter ? "page" : undefined}
            className={
              f.id === filter
                ? "rounded-full bg-primary px-3 py-1 text-sm font-medium text-primary-foreground"
                : "rounded-full border bg-card px-3 py-1 text-sm font-medium text-muted-foreground hover:text-foreground"
            }
          >
            {f.label}
          </Link>
        ))}
        {text ? (
          <Link
            to="."
            from={Route.fullPath}
            search={(prev) => ({ ...prev, q: undefined })}
            onClick={() => setDraftText("")}
            className="inline-flex items-center gap-1 rounded-full bg-highlight-soft px-3 py-1 text-sm font-medium text-highlight-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
            Limpar busca “{text}”
          </Link>
        ) : null}
      </div>

      <div className="mt-5">
        {gmail !== "ready" ? (
          <GmailNotice
            state={gmail}
            {...(gmail === "error" ? { onRetry: () => void query.refetch() } : {})}
          />
        ) : items.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center">
            <h2 className="text-lg font-semibold">Nada por aqui</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {text
                ? "Nenhum e-mail combina com essa busca."
                : "Nenhum e-mail neste filtro. Tente “Todos”."}
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-paper">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/inbox/$messageId"
                    params={{ messageId: item.id }}
                    className="block px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-hidden"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                      <span
                        className={`truncate text-sm ${item.unread ? "font-semibold text-foreground" : "text-foreground/80"}`}
                      >
                        {item.unread ? (
                          <span
                            className="mr-2 inline-block size-2 rounded-full bg-highlight align-middle"
                            aria-label="Não lido"
                          />
                        ) : null}
                        {item.from.name}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatWhen(item.receivedAt)}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-sm ${item.unread ? "font-semibold" : "font-medium"}`}
                    >
                      {item.subject}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                      {item.snippet}
                    </p>
                    {item.draftStatus === "in_gmail" ? (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                        <CheckCheck className="size-3" aria-hidden="true" />
                        Nos rascunhos do Gmail
                      </span>
                    ) : item.draftStatus === "pending" ? (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-highlight-soft px-2 py-0.5 text-xs font-medium text-highlight-foreground">
                        <PenLine className="size-3" aria-hidden="true" />
                        Rascunho para revisar
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
            {query.hasNextPage ? (
              <div className="mt-4 text-center">
                <Button
                  variant="outline"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {query.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
