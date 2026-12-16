import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { FileText, Inbox, LogOut, Settings2, ShieldAlert } from "lucide-react";

import { Logo } from "@/components/Logo";
import { PageError, PageSkeleton } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { deskStatusQuery } from "@/lib/desk.queries";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { userEmail: data.user.email ?? "" };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(deskStatusQuery),
  pendingComponent: () => (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageSkeleton />
    </div>
  ),
  errorComponent: (props) => (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageError {...props} />
    </div>
  ),
  component: AppLayout,
});

const NAV = [
  { to: "/inbox", label: "Entrada", icon: Inbox },
  { to: "/drafts", label: "Rascunhos", icon: FileText },
  { to: "/settings", label: "Preferências", icon: Settings2 },
] as const;

function AppLayout() {
  const { data: status } = useSuspenseQuery(deskStatusQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-sm">
        <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <Link to="/inbox" className="min-w-0">
            <Logo />
          </Link>
          <Button variant="ghost" size="sm" onClick={() => void handleSignOut()}>
            <LogOut aria-hidden="true" />
            Sair
          </Button>
        </div>
        {status.isOwner ? (
          <nav className="mx-auto flex max-w-3xl gap-1 px-3" aria-label="Seções">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-1.5 border-b-2 border-transparent px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "border-highlight! text-foreground!" }}
              >
                <item.icon className="size-4" aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {status.isOwner ? (
          <Outlet />
        ) : (
          <div className="rounded-xl border bg-card p-6 text-center">
            <ShieldAlert className="mx-auto size-8 text-highlight" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-semibold">Este app já tem dono</h1>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
              O Reply Desk trabalha com a caixa de entrada de uma única pessoa, e outra conta já é a
              dona dele. Entre com a conta certa para continuar.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
