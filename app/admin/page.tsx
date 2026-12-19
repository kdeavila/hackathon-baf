"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

type Organization = { id: string; name: string; status: string };
const labels: Record<string, string> = { pending: "Pendiente", active: "Habilitada", revoked: "Revocada" };

export default function AdminPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [message, setMessage] = useState("Comprobando acceso…");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setMessage("Inicia sesión con una cuenta de la fundación."); return; }
      const { data: isAdmin, error: adminError } = await supabase.rpc("is_foundation_admin");
      if (adminError) throw adminError;
      if (!isAdmin) { setMessage("Esta cuenta no tiene acceso al panel de la fundación."); return; }
      setAuthorized(true);
      const { data, error } = await supabase.from("organizations").select("id,name,status").order("created_at");
      if (error) throw error;
      setOrganizations(data ?? []);
      setMessage(data?.length ? "" : "No hay organizaciones registradas todavía.");
    } catch { setMessage("No fue posible cargar el panel. Revisa la conexión y las migraciones."); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function changeStatus(id: string, status: "active" | "revoked") {
    setBusy(id);
    try {
      const { error } = await createClient().rpc("set_organization_status", { p_organization_id: id, p_status: status });
      if (error) throw error;
      await load();
    } catch { setMessage("No fue posible actualizar la habilitación. Inténtalo de nuevo."); }
    finally { setBusy(null); }
  }

  return <main className="mx-auto max-w-3xl px-6 py-10 text-zinc-900">
    <nav className="flex gap-5 text-sm font-semibold text-emerald-800"><Link href="/" className="underline">Inicio</Link><Link href="/organizacion" className="underline">Organización</Link></nav>
    <h1 className="mt-8 text-3xl font-bold">Panel de la fundación</h1>
    <p className="mt-3 text-zinc-700">Revisa los requisitos por fuera de la plataforma antes de habilitar una organización.</p>
    {message && <p role="status" className="mt-6">{message}</p>}
    {!authorized && <Link href="/ingresar" className="mt-4 inline-block font-semibold text-emerald-800 underline">Ingresar</Link>}
    {authorized && <ul className="mt-6 divide-y divide-zinc-200 border-y border-zinc-200">{organizations.map((org) => <li key={org.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
      <div><p className="font-semibold">{org.name}</p><p className="text-sm text-zinc-700">{labels[org.status] ?? org.status}</p></div>
      <div className="flex gap-3">{org.status !== "active" && <button disabled={busy !== null} onClick={() => changeStatus(org.id, "active")} className="rounded bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Habilitar</button>}{org.status === "active" && <button disabled={busy !== null} onClick={() => changeStatus(org.id, "revoked")} className="rounded border border-zinc-500 px-4 py-2 font-semibold disabled:opacity-50">Revocar</button>}</div>
    </li>)}</ul>}
  </main>;
}
