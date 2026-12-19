"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

type Organization = { id: string; name: string; status: string; created_at: string };
type Campaign = { id: string; title: string; status: string; target_cop: number; organization_id: string; escrow_contract_id: string | null };
type Filter = "all" | "pending" | "active" | "revoked";
const labels: Record<string, string> = { pending: "Pendiente", active: "Habilitada", revoked: "Revocada" };
const currency = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export default function AdminPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [message, setMessage] = useState("Comprobando acceso…");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setAuthorized(false); setMessage("Inicia sesión con una cuenta de la fundación."); return; }
      const { data: isAdmin, error: adminError } = await supabase.rpc("is_foundation_admin");
      if (adminError) throw adminError;
      if (!isAdmin) { setAuthorized(false); setMessage("Esta cuenta no tiene acceso al panel de la fundación."); return; }
      const [orgResult, campaignResult] = await Promise.all([
        supabase.from("organizations").select("id,name,status,created_at").order("created_at", { ascending: false }),
        supabase.from("campaigns").select("id,title,status,target_cop,organization_id,escrow_contract_id").order("created_at", { ascending: false }),
      ]);
      if (orgResult.error || campaignResult.error) throw orgResult.error ?? campaignResult.error;
      setOrganizations(orgResult.data ?? []);
      setCampaigns(campaignResult.data ?? []);
      setAuthorized(true);
      setMessage("");
    } catch { setMessage("No fue posible cargar el panel. Comprueba la conexión y vuelve a intentarlo."); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function changeStatus(id: string, status: "active" | "revoked") {
    setBusy(id);
    setMessage("");
    try {
      const { error } = await createClient().rpc("set_organization_status", { p_organization_id: id, p_status: status });
      if (error) throw error;
      await load();
    } catch { setMessage("No fue posible actualizar la habilitación. Inténtalo de nuevo."); }
    finally { setBusy(null); }
  }

  const visible = useMemo(() => filter === "all" ? organizations : organizations.filter((org) => org.status === filter), [filter, organizations]);
  const pending = organizations.filter((org) => org.status === "pending").length;
  const active = organizations.filter((org) => org.status === "active").length;

  if (!authorized) return <main className="mx-auto max-w-lg px-6 py-16 text-zinc-900"><Link href="/" className="text-sm font-semibold text-emerald-800 underline">Volver al inicio</Link><h1 className="mt-8 text-3xl font-bold">Panel de la fundación</h1><p role="status" className="mt-4 text-zinc-700">{message}</p><Link href="/ingresar" className="mt-6 inline-block rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white">Ingresar</Link></main>;

  return <div className="min-h-screen bg-[#f4f7f5] text-[#18362b] lg:flex">
    <aside className="bg-[#153d2d] px-6 py-6 text-white lg:min-h-screen lg:w-64 lg:shrink-0 lg:px-7 lg:py-9">
      <Link href="/" className="text-2xl font-bold tracking-tight">renova<span className="text-[#b8e7b3]">.</span></Link>
      <p className="mt-1 text-xs text-emerald-100">Bloque Solidario</p>
      <nav aria-label="Navegación del panel" className="mt-8 flex flex-wrap gap-2 lg:mt-14 lg:flex-col">
        <a href="#resumen" className="rounded-lg bg-white/15 px-4 py-3 text-sm font-semibold">Resumen</a>
        <a href="#organizaciones" className="rounded-lg px-4 py-3 text-sm text-emerald-50 hover:bg-white/10">Organizaciones</a>
        <a href="#campanas" className="rounded-lg px-4 py-3 text-sm text-emerald-50 hover:bg-white/10">Campañas</a>
        <Link href="/organizacion" className="rounded-lg px-4 py-3 text-sm text-emerald-50 hover:bg-white/10">Vista de organización</Link>
      </nav>
      <p className="mt-10 border-t border-white/20 pt-5 text-xs leading-5 text-emerald-100">Fundación Reciclando Sonrisas<br />Entorno de prueba</p>
    </aside>
    <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10" id="resumen">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#d6e2da] pb-7">
          <div><p className="text-sm font-semibold text-emerald-800">Fundación Reciclando Sonrisas</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Panel de gestión</h1><p className="mt-2 text-sm text-[#526d5e]">Acompaña organizaciones y consulta sus iniciativas desde un solo lugar.</p></div>
          <button onClick={() => void load()} className="rounded-lg border border-[#bed1c3] bg-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-50">Actualizar datos</button>
        </div>
        {message && <p role="status" className="mt-5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{message}</p>}
        <div className="mt-7 grid gap-px overflow-hidden rounded-xl border border-[#d6e2da] bg-[#d6e2da] sm:grid-cols-3">
          <div className="bg-white p-5"><p className="text-sm text-[#526d5e]">Organizaciones registradas</p><p className="mt-3 text-3xl font-bold tabular-nums">{organizations.length}</p><p className="mt-1 text-xs text-[#526d5e]">En la plataforma</p></div>
          <div className="bg-white p-5"><p className="text-sm text-[#526d5e]">Pendientes de revisión</p><p className="mt-3 text-3xl font-bold tabular-nums">{pending}</p><p className="mt-1 text-xs text-[#526d5e]">Requieren decisión</p></div>
          <div className="bg-white p-5"><p className="text-sm text-[#526d5e]">Organizaciones habilitadas</p><p className="mt-3 text-3xl font-bold tabular-nums">{active}</p><p className="mt-1 text-xs text-[#526d5e]">Pueden crear campañas</p></div>
        </div>
        <section id="organizaciones" className="mt-10 scroll-mt-6 rounded-xl border border-[#d6e2da] bg-white">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e3ebe5] p-6"><div><h2 className="text-xl font-bold">Organizaciones</h2><p className="mt-1 text-sm text-[#526d5e]">Revisa sus requisitos antes de cambiar su habilitación.</p></div><label className="text-sm font-semibold">Estado <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="ml-2 rounded-lg border border-[#bed1c3] bg-white px-3 py-2 font-normal"><option value="all">Todas</option><option value="pending">Pendientes</option><option value="active">Habilitadas</option><option value="revoked">Revocadas</option></select></label></div>
          {visible.length === 0 ? <p className="p-6 text-sm text-[#526d5e]">No hay organizaciones para este estado.</p> : <ul className="divide-y divide-[#e3ebe5]">{visible.map((org) => <li key={org.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5"><div><p className="font-semibold">{org.name}</p><p className="mt-1 text-sm text-[#526d5e]">{labels[org.status] ?? org.status}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${org.status === "active" ? "bg-emerald-100 text-emerald-900" : org.status === "pending" ? "bg-amber-100 text-amber-900" : "bg-zinc-100 text-zinc-700"}`}>{labels[org.status] ?? org.status}</span>{org.status !== "active" ? <button disabled={busy !== null} onClick={() => changeStatus(org.id, "active")} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50">{busy === org.id ? "Guardando…" : "Habilitar"}</button> : <button disabled={busy !== null} onClick={() => changeStatus(org.id, "revoked")} className="rounded-lg border border-[#bed1c3] px-4 py-2 text-sm font-semibold hover:bg-emerald-50 disabled:opacity-50">{busy === org.id ? "Guardando…" : "Revocar"}</button>}</div></li>)}</ul>}
        </section>
        <section id="campanas" className="mt-8 scroll-mt-6 rounded-xl border border-[#d6e2da] bg-white">
          <div className="border-b border-[#e3ebe5] p-6"><h2 className="text-xl font-bold">Campañas recientes</h2><p className="mt-1 text-sm text-[#526d5e]">Consulta los proyectos registrados y el estado de su financiación.</p></div>
          {campaigns.length === 0 ? <p className="p-6 text-sm text-[#526d5e]">Todavía no hay campañas registradas.</p> : <ul className="divide-y divide-[#e3ebe5]">{campaigns.map((campaign) => <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-5"><div><Link href={`/campanas/${campaign.id}`} className="font-semibold text-emerald-800 underline underline-offset-4">{campaign.title}</Link><p className="mt-1 text-sm text-[#526d5e]">{organizations.find((org) => org.id === campaign.organization_id)?.name ?? "Organización"} · {campaign.status === "draft" ? "Borrador" : campaign.status}</p></div><div className="text-right"><p className="font-semibold">{currency.format(campaign.target_cop)} COP</p><p className="mt-1 text-xs text-[#526d5e]">{campaign.escrow_contract_id ? "Escrow asociado" : "Escrow pendiente"}</p></div></li>)}</ul>}
        </section>
        <p className="mt-6 text-xs leading-5 text-[#526d5e]">Los valores provienen de los registros de la plataforma. Las donaciones y liberaciones se mostrarán cuando la integración de Stellar esté conectada.</p>
      </div>
    </main>
  </div>;
}
