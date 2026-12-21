"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Sesión de la persona que usa la aplicación y su rol. Sirve para decidir
 * qué mostrar; los permisos reales los aplica la base de datos.
 */
export type Session =
  | { status: "loading" }
  | { status: "unavailable"; reason: "config" | "network" }
  | { status: "anonymous" }
  | { status: "ready"; email: string; isAdmin: boolean };

type SessionContextValue = {
  session: Session;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);
const LOADING: Session = { status: "loading" };
const subscribeToNothing = () => () => {};

async function readSession(): Promise<Session> {
  let client;
  try {
    client = createClient();
  } catch {
    return { status: "unavailable", reason: "config" };
  }
  try {
    const { data, error } = await client.auth.getUser();
    if (!data.user) {
      return error?.name === "AuthRetryableFetchError" ? { status: "unavailable", reason: "network" } : { status: "anonymous" };
    }
    const admin = await client.rpc("is_foundation_admin");
    if (admin.error) throw admin.error;
    return { status: "ready", email: data.user.email ?? "", isAdmin: admin.data === true };
  } catch {
    return { status: "unavailable", reason: "network" };
  }
}

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session>(LOADING);

  const refresh = useCallback(async () => setSession(await readSession()), []);

  useEffect(() => {
    let active = true;
    const update = () => void readSession().then((next) => active && setSession(next));
    update();

    let unsubscribe = () => {};
    try {
      // Supabase pide no hacer consultas dentro de este aviso: se difieren.
      const { data } = createClient().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(update, 0);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      // Sin configuración no hay sesión que escuchar; `update` ya lo informa.
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      // "local" cierra solo este navegador; el valor por defecto cerraría la cuenta en todos los dispositivos.
      await createClient().auth.signOut({ scope: "local" });
    } finally {
      await refresh();
    }
  }, [refresh]);

  const value = useMemo(() => ({ session, refresh, signOut }), [session, refresh, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * Durante la hidratación siempre informa "loading", igual que el servidor;
 * así el HTML inicial coincide aunque la sesión ya se haya resuelto.
 */
export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  const hydrated = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!value) throw new Error("useSession debe usarse dentro de SessionProvider");
  return hydrated ? value : { ...value, session: LOADING };
}

/** Pantalla principal de cada rol. */
export function homeFor(session: Session): string {
  if (session.status !== "ready") return "/ingresar";
  return session.isAdmin ? "/admin" : "/organizacion";
}
