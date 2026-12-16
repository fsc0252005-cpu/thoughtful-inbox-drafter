import { createFileRoute, Link } from "@tanstack/react-router";
import { FileCheck2, Inbox, PenLine } from "lucide-react";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const TITLE = "Reply Desk — respostas de e-mail prontas para revisar";
const DESCRIPTION =
  "A IA lê o e-mail, escreve o rascunho da resposta e deixa tudo pronto para você revisar no Gmail. Nada é enviado sem você.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  {
    icon: Inbox,
    title: "Escolha um e-mail",
    text: "Sua caixa de entrada do Gmail aparece aqui, com busca e filtros.",
  },
  {
    icon: PenLine,
    title: "A IA escreve o rascunho",
    text: "No tom que você escolher e com o recado que você quiser passar.",
  },
  {
    icon: FileCheck2,
    title: "Você revisa e decide",
    text: "Ajuste o texto e mande para os rascunhos do Gmail. O envio é sempre seu.",
  },
];

function Index() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <Button asChild variant="outline" size="sm">
          {signedIn ? <Link to="/inbox">Abrir o app</Link> : <Link to="/auth">Entrar</Link>}
        </Button>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20">
        <section className="grid gap-10 pt-8 md:grid-cols-[1.05fr_1fr] md:items-center md:pt-16">
          <div>
            <p className="inline-block rounded-full bg-highlight-soft px-3 py-1 text-xs font-semibold tracking-wide text-highlight-foreground uppercase">
              Para o seu Gmail
            </p>
            <h1 className="mt-4 text-4xl leading-[1.08] font-semibold text-balance sm:text-5xl">
              Respostas escritas pela IA, enviadas só depois da sua revisão.
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
              O Reply Desk lê o e-mail que chegou, propõe a resposta e guarda o texto nos rascunhos
              do Gmail. Você lê, ajusta e envia quando quiser.
            </p>
            <div className="mt-7">
              <Button asChild size="lg">
                {signedIn ? (
                  <Link to="/inbox">Ir para a caixa de entrada</Link>
                ) : (
                  <Link to="/auth">Começar</Link>
                )}
              </Button>
            </div>
          </div>

          <div className="relative" aria-hidden="true">
            <div className="rotate-[-1.5deg] rounded-xl border bg-card p-5 shadow-paper">
              <p className="text-xs text-muted-foreground">De: Marina Souza</p>
              <p className="mt-1 font-display text-lg font-semibold">Proposta para o evento de março</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Oi! Conseguimos fechar a data? Preciso confirmar o número de convidados até sexta.
              </p>
            </div>
            <div className="-mt-3 ml-6 rotate-[1deg] rounded-xl border border-primary/25 bg-accent p-5 shadow-paper">
              <p className="flex items-center gap-2 text-xs font-semibold text-accent-foreground">
                <PenLine className="size-3.5" /> Rascunho para revisar
              </p>
              <p className="mt-2 text-sm leading-relaxed text-accent-foreground">
                Oi, Marina! Podemos fechar a data, sim. Sobre os convidados, o número é{" "}
                <span className="rounded bg-highlight-soft px-1 font-medium text-highlight-foreground">
                  [confirmar número]
                </span>
                . Te aviso até quinta.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.title} className="rounded-xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary">
                  <step.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="font-display text-sm text-muted-foreground">Passo {i + 1}</span>
              </div>
              <h2 className="mt-3 text-lg font-semibold">{step.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
