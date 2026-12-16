import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Carregando">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}

export function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="rounded-xl border bg-card p-6 text-center">
      <h2 className="text-lg font-semibold">Esta página não carregou</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Algo deu errado do nosso lado. Tente de novo.
      </p>
      <Button
        className="mt-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Tentar de novo
      </Button>
    </div>
  );
}

export function PageNotFound() {
  return (
    <div className="rounded-xl border bg-card p-6 text-center">
      <h2 className="text-lg font-semibold">Não encontramos isso</h2>
      <p className="mt-1 text-sm text-muted-foreground">O que você procura não existe mais.</p>
    </div>
  );
}
