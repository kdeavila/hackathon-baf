"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) setMessage("No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.");
      else router.push("/organizacion");
    } catch {
      setMessage("No pudimos conectar con Supabase. Comprueba la configuración.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-lg px-6 py-10 text-zinc-900">
    <Link className="text-sm font-semibold text-emerald-800 underline" href="/">Volver al inicio</Link>
    <h1 className="mt-8 text-3xl font-bold">Ingresar a Renova</h1>
    <p className="mt-3 text-zinc-700">Usa una cuenta de prueba creada para la organización o la fundación.</p>
    <form className="mt-8 space-y-5" onSubmit={signIn}>
      <label className="block font-semibold">Correo
        <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" />
      </label>
      <label className="block font-semibold">Contraseña
        <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" />
      </label>
      <button disabled={busy} className="rounded bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Ingresando…" : "Ingresar"}</button>
      {message && <p role="alert" className="text-red-800">{message}</p>}
    </form>
  </main>;
}
