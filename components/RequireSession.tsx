"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "@/components/SessionProvider";
import { button, Notice, Page } from "@/components/ui";

/**
 * Muestra el contenido solo a quien tiene el rol indicado. Sin sesión envía a
 * ingresar; a la fundación la lleva a su tablero si abre una pantalla de
 * organización. Es una guía de navegación: la base de datos aplica los permisos.
 */
export default function RequireSession({ role, children }: { role: "admin" | "organization"; children: React.ReactNode }) {
  const { session, refresh } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  const redirectTo =
    session.status === "anonymous"
      ? `/ingresar?next=${encodeURIComponent(pathname)}`
      : session.status === "ready" && session.isAdmin && role === "organization"
        ? "/admin"
        : null;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (session.status === "ready" && session.isAdmin === (role === "admin")) return <>{children}</>;

  if (session.status === "unavailable") {
    return (
      <Page width="narrow">
        <Notice tone="error">
          {session.reason === "config"
            ? "Falta configurar la conexión con Supabase en .env.local, por lo que no es posible iniciar sesión."
            : "No fue posible comprobar tu sesión. Revisa la conexión e inténtalo de nuevo."}
        </Notice>
        <button onClick={() => void refresh()} className={`${button.secondary} mt-5`}>
          Reintentar
        </button>
      </Page>
    );
  }

  if (session.status === "ready" && !redirectTo) {
    return (
      <Page width="narrow">
        <Notice tone="warning">Esta cuenta no tiene acceso al tablero de la fundación.</Notice>
        <Link href="/organizacion" className={`${button.primary} mt-5`}>
          Ir a mi organización
        </Link>
      </Page>
    );
  }

  return (
    <Page width="narrow">
      <p role="status" className="text-sm text-muted">
        Comprobando acceso…
      </p>
    </Page>
  );
}
