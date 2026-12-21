"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { homeFor, useSession } from "@/components/SessionProvider";
import { button, Field, input, Notice, Page } from "@/components/ui";

/** Solo se aceptan destinos internos, para no redirigir fuera de la aplicación. */
function safeNext(): string | null {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/[A-Za-z0-9/_-]*$/.test(next) ? next : null;
}

export default function SignInPage() {
  const router = useRouter();
  const { session, refresh } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Con sesión activa cada rol va a su pantalla: la fundación al tablero y la organización a su espacio.
  useEffect(() => {
    if (session.status === "ready") router.replace(safeNext() ?? homeFor(session));
  }, [session, router]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) setMessage("No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.");
      else await refresh();
    } catch {
      setMessage("No pudimos conectar con Supabase. Comprueba la configuración.");
    } finally {
      setBusy(false);
    }
  }

  const entering = busy || session.status === "ready";

  return (
    <Page width="narrow">
      <div className="rounded-xl border border-line-strong bg-white p-6 sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight">Ingresar a Renova</h1>
        <p className="mt-2 text-sm text-muted">
          Usa la cuenta de tu organización o de la fundación. Al ingresar te llevamos a la pantalla que corresponde a tu rol.
        </p>
        {session.status === "unavailable" && session.reason === "config" && (
          <Notice tone="error">Falta configurar la conexión con Supabase en .env.local, por lo que no es posible iniciar sesión.</Notice>
        )}
        <form className="mt-6 space-y-5" onSubmit={signIn}>
          <Field label="Correo">
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={input} />
          </Field>
          <Field label="Contraseña">
            <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={input} />
          </Field>
          <button disabled={entering} className={`${button.primary} w-full`}>
            {entering ? "Ingresando…" : "Ingresar"}
          </button>
          {message && <Notice tone="error">{message}</Notice>}
        </form>
      </div>
    </Page>
  );
}
