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
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  // Con sesión activa cada rol va a su pantalla: la fundación al tablero y la organización a su espacio.
  useEffect(() => {
    if (session.status === "ready") router.replace(safeNext() ?? homeFor(session));
  }, [session, router]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setNotice("");
    try {
      if (creating) {
        // Las cuentas nuevas son de organización; las de fundación las da de alta un administrador.
        const { data, error } = await createClient().auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/ingresar` } });
        if (error) setMessage("No pudimos crear la cuenta. Usa un correo válido y una contraseña de al menos seis caracteres.");
        else if (data.session) await refresh();
        else {
          setCreating(false);
          setNotice("Te enviamos un correo para confirmar la cuenta. Abre el enlace y luego ingresa aquí. Si ya tenías una cuenta con ese correo, ingresa con tu contraseña.");
        }
        return;
      }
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
        <h1 className="text-3xl font-bold tracking-tight">{creating ? "Crear cuenta de organización" : "Ingresar a Renova"}</h1>
        <p className="mt-2 text-sm text-muted">
          {creating
            ? "Crea la cuenta con la que tu organización solicitará la habilitación y gestionará sus campañas."
            : "Usa la cuenta de tu organización o de la fundación. Al ingresar te llevamos a la pantalla que corresponde a tu rol."}
        </p>
        {session.status === "unavailable" && session.reason === "config" && (
          <Notice tone="error">Falta configurar la conexión con Supabase en .env.local, por lo que no es posible iniciar sesión.</Notice>
        )}
        <form className="mt-6 space-y-5" onSubmit={signIn}>
          <Field label="Correo">
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={input} />
          </Field>
          <Field label="Contraseña">
            <input required type="password" minLength={6} autoComplete={creating ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} className={input} />
          </Field>
          <button disabled={entering} className={`${button.primary} w-full`}>
            {entering ? "Un momento…" : creating ? "Crear cuenta" : "Ingresar"}
          </button>
          {message && <Notice tone="error">{message}</Notice>}
          {notice && <Notice>{notice}</Notice>}
          <button type="button" onClick={() => { setCreating(!creating); setMessage(""); }} className={`${button.link} block`}>
            {creating ? "Ya tengo cuenta: ingresar" : "Mi organización no tiene cuenta: crear una"}
          </button>
        </form>
      </div>
    </Page>
  );
}
