"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

type Organization = { id: string; name: string; status: string };
type Campaign = { id: string; title: string; status: string; target_cop: number };
const statusLabel: Record<string, string> = { pending: "Pendiente de revisión", active: "Habilitada", revoked: "Habilitación revocada" };

export default function OrganizationPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("Cargando organizaciones…");
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setSignedIn(false); setMessage("Inicia sesión para gestionar tu organización."); return; }
      setSignedIn(true);
      const { data, error } = await supabase.from("organizations").select("id,name,status").eq("owner_user_id", user.id).order("created_at");
      if (error) throw error;
      setOrganizations(data ?? []);
      const ids = (data ?? []).map((organization) => organization.id);
      if (ids.length) {
        const { data: items, error: campaignError } = await supabase.from("campaigns").select("id,title,status,target_cop").in("organization_id", ids).order("created_at", { ascending: false });
        if (campaignError) throw campaignError;
        setCampaigns(items ?? []);
      }
      setMessage(data?.length ? "" : "Aún no tienes organizaciones registradas.");
    } catch { setMessage("No fue posible cargar las organizaciones. Revisa la conexión y las migraciones."); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await createClient().rpc("register_organization", { p_name: name });
      if (error) throw error;
      setName("");
      await load();
    } catch { setMessage("No fue posible registrar la organización. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-3xl px-6 py-10 text-zinc-900">
    <nav className="flex gap-5 text-sm font-semibold text-emerald-800"><Link href="/" className="underline">Inicio</Link><Link href="/admin" className="underline">Panel de fundación</Link></nav>
    <h1 className="mt-8 text-3xl font-bold">Tu organización</h1>
    <p className="mt-3 text-zinc-700">La fundación revisa la organización y decide su habilitación.</p>
    {message && <p role="status" className="mt-6">{message}</p>}
    {!signedIn && <Link href="/ingresar" className="mt-4 inline-block font-semibold text-emerald-800 underline">Ingresar</Link>}
    {organizations.length > 0 && <ul className="mt-6 divide-y divide-zinc-200 border-y border-zinc-200">{organizations.map((org) => <li key={org.id} className="flex justify-between gap-4 py-4"><span className="font-semibold">{org.name}</span><span>{statusLabel[org.status] ?? org.status}</span></li>)}</ul>}
    {signedIn && <section className="mt-8 border-t border-zinc-300 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-xl font-bold">Tus campañas</h2>{organizations.some((org) => org.status === "active") && <Link href="/campanas/nueva" className="rounded bg-emerald-800 px-4 py-2 font-semibold text-white">Crear campaña</Link>}</div>
      {!organizations.some((org) => org.status === "active") && <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Para crear una campaña, una organización debe estar habilitada por la fundación. Si ya solicitaste la habilitación, espera la revisión o consulta con la fundación.</p>}
      {campaigns.length ? <ul className="mt-4 divide-y divide-zinc-200">{campaigns.map((item) => <li key={item.id} className="flex justify-between gap-4 py-4"><Link href={`/campanas/${item.id}`} className="font-semibold text-emerald-800 underline">{item.title}</Link><span>{item.status === "draft" ? "Borrador" : item.status}</span></li>)}</ul> : <p className="mt-4 text-zinc-700">Aún no tienes campañas registradas.</p>}
    </section>}
    {signedIn && <form onSubmit={register} className="mt-8 space-y-4 border-t border-zinc-300 pt-6">
      <h2 className="text-xl font-bold">Registrar organización</h2>
      <label className="block font-semibold">Nombre
        <input required value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" />
      </label>
      <button disabled={busy} className="rounded bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Registrando…" : "Solicitar habilitación"}</button>
    </form>}
  </main>;
}
