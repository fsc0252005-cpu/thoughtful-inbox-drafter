import { MailWarning, PlugZap, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { GmailState } from "@/lib/desk.functions";

const COPY: Record<Exclude<GmailState, "ready">, { title: string; text: string }> = {
  not_connected: {
    title: "Falta conectar o seu Gmail",
    text: "O app ainda não tem acesso à sua caixa de entrada. Volte ao chat do Lovable, peça para conectar o Gmail e aprove o cartão que aparece. Depois é só voltar aqui.",
  },
  needs_access: {
    title: "O acesso ao Gmail precisa ser renovado",
    text: "A conexão existe, mas o Gmail recusou o pedido. Volte ao chat do Lovable e peça para reconectar o Gmail com permissão de leitura e de rascunhos.",
  },
  error: {
    title: "O Gmail não respondeu",
    text: "Não foi possível falar com o Gmail agora. Seus rascunhos guardados continuam aqui. Tente de novo em instantes.",
  },
};

export function GmailNotice({
  state,
  onRetry,
}: {
  state: Exclude<GmailState, "ready">;
  onRetry?: () => void;
}) {
  const copy = COPY[state];
  const Icon = state === "not_connected" ? PlugZap : MailWarning;
  return (
    <div className="rounded-xl border border-dashed border-highlight/50 bg-highlight-soft/60 p-5 sm:p-6">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-highlight-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{copy.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.text}</p>
          {onRetry ? (
            <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
              <RefreshCw aria-hidden="true" />
              Tentar de novo
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
