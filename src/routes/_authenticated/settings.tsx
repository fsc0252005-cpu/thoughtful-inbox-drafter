import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleCheck, CircleDashed } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageError, PageNotFound, PageSkeleton } from "@/components/PageStates";
import { TonePicker } from "@/components/TonePicker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { savePreferences } from "@/lib/desk.functions";
import { deskStatusQuery, preferencesQuery } from "@/lib/desk.queries";
import { TONES, type ToneId } from "@/lib/tones";

export const Route = createFileRoute("/_authenticated/settings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(preferencesQuery),
  head: () => ({
    meta: [
      { title: "Preferências — Reply Desk" },
      { name: "description", content: "Ensine à IA o seu jeito de escrever." },
      { property: "og:title", content: "Preferências — Reply Desk" },
      { property: "og:description", content: "Ensine à IA o seu jeito de escrever." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  pendingComponent: PageSkeleton,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  component: SettingsPage,
});

function asTone(value: string): ToneId {
  return TONES.find((t) => t.id === value)?.id ?? "cordial";
}

function SettingsPage() {
  const { data: prefs } = useSuspenseQuery(preferencesQuery);
  const { data: status } = useSuspenseQuery(deskStatusQuery);
  const { userEmail } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [tone, setTone] = useState<ToneId>(asTone(prefs.defaultTone));
  const [notes, setNotes] = useState(prefs.writingNotes);
  const [signature, setSignature] = useState(prefs.signature);

  const save = useServerFn(savePreferences);
  const mutation = useMutation({
    mutationFn: () =>
      save({ data: { defaultTone: tone, writingNotes: notes, signature } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: preferencesQuery.queryKey });
      toast.success("Preferências salvas.");
    },
    onError: () => toast.error("Não foi possível salvar. Tente de novo."),
  });

  const connected = status.gmail === "ready";

  return (
    <div>
      <h1 className="text-2xl font-semibold">Preferências</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Valem para as próximas respostas que a IA escrever.
      </p>

      <section className="mt-5 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Contas</h2>
        <dl className="mt-3 grid gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Você entrou como</dt>
            <dd className="truncate font-medium">{userEmail || "conta sem e-mail"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Gmail usado pelo app</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
              {connected ? (
                <>
                  <CircleCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{status.address || "Conectado"}</span>
                </>
              ) : (
                <>
                  <CircleDashed className="size-4 shrink-0 text-highlight" aria-hidden="true" />
                  <span>
                    {status.gmail === "not_connected"
                      ? "Ainda não conectado"
                      : "Conexão com problema"}
                  </span>
                </>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <form
        className="mt-5 rounded-xl border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <h2 className="text-lg font-semibold">Seu jeito de escrever</h2>

        <div className="mt-4">
          <Label>Tom padrão</Label>
          <div className="mt-2">
            <TonePicker value={tone} onChange={setTone} />
          </div>
        </div>

        <div className="mt-5">
          <Label htmlFor="notes">Sobre você e seu estilo</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Quem você é, como costuma cumprimentar, o que evitar. A IA lê isso antes de escrever.
          </p>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            maxLength={4000}
            placeholder="Ex.: Sou arquiteta, trato clientes por você, frases curtas, sem emojis."
            className="mt-2 bg-background"
          />
        </div>

        <div className="mt-5">
          <Label htmlFor="signature">Assinatura</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Entra no fim de cada resposta escrita pela IA.
          </p>
          <Textarea
            id="signature"
            value={signature}
            onChange={(e) => setSignature(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={"Abraço,\nSeu nome"}
            className="mt-2 bg-background"
          />
        </div>

        <Button type="submit" className="mt-5" disabled={mutation.isPending}>
          {mutation.isPending ? "Salvando…" : "Salvar preferências"}
        </Button>
      </form>
    </div>
  );
}
