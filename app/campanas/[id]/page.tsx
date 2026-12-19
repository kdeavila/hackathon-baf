"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import EvidenceUpload from "@/components/EvidenceUpload";

type Campaign = { title: string; description: string; target_cop: number; status: string; escrow_contract_id: string | null; organization_id: string };
type Milestone = { id: string; position: number; description: string; amount_cop: number; status: string };
type Evidence = { milestone_id: string; status: string; review_note: string | null; created_at: string };
const currency = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [message, setMessage] = useState("Cargando campaña…");
  const [isOwner, setIsOwner] = useState(false);

  const load = useCallback(async () => {
      try {
        const client = createClient();
        const [campaignResult, milestoneResult] = await Promise.all([
          client.from("campaigns").select("title,description,target_cop,status,escrow_contract_id,organization_id").eq("id", id).maybeSingle(),
          client.from("milestones").select("id,position,description,amount_cop,status").eq("campaign_id", id).order("position"),
        ]);
        if (campaignResult.error || milestoneResult.error) throw campaignResult.error ?? milestoneResult.error;
        if (!campaignResult.data) { setMessage("No encontramos esta campaña o no tienes acceso."); return; }
        const { data: { user } } = await client.auth.getUser();
        if (user) {
          const { data: organization } = await client.from("organizations").select("id").eq("id", campaignResult.data.organization_id).eq("owner_user_id", user.id).maybeSingle();
          setIsOwner(!!organization);
        }
        const milestoneIds = (milestoneResult.data ?? []).map((milestone) => milestone.id);
        if (user && milestoneIds.length) {
          const { data: reviews, error } = await client.from("evidence").select("milestone_id,status,review_note,created_at").in("milestone_id", milestoneIds).order("created_at", { ascending: false });
          if (error) throw error;
          setEvidence(reviews ?? []);
        } else setEvidence([]);
        setCampaign(campaignResult.data);
        setMilestones(milestoneResult.data ?? []);
        setMessage("");
      } catch { setMessage("No pudimos cargar la campaña. Revisa la conexión."); }
  }, [id]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  return <main className="mx-auto max-w-3xl px-6 py-10 text-zinc-900">
    <Link href="/organizacion" className="text-sm font-semibold text-emerald-800 underline">Volver a mi organización</Link>
    {message && <p role="status" className="mt-8">{message}</p>}
    {campaign && <>
      <p className="mt-8 text-sm font-semibold text-emerald-800">{campaign.status === "draft" ? "BORRADOR" : campaign.status.toUpperCase()}</p>
      <h1 className="mt-2 text-3xl font-bold">{campaign.title}</h1>
      <p className="mt-4 text-zinc-700">{campaign.description}</p>
      <div className="mt-8 border-y border-zinc-200 py-5"><p className="text-sm text-zinc-700">Meta de financiación</p><p className="mt-1 text-2xl font-bold">{currency.format(campaign.target_cop)} COP</p></div>
      <h2 className="mt-8 text-xl font-bold">Hitos y entregables</h2>
      <ol className="mt-4 divide-y divide-zinc-200">{milestones.map((milestone) => {
        const latest = evidence.find((item) => item.milestone_id === milestone.id);
        return <li key={milestone.id} className="py-4"><div className="flex justify-between gap-5"><div><p className="font-semibold">{milestone.position}. {milestone.description}</p><p className="mt-1 text-sm text-zinc-700">Estado: {({ pending: "Pendiente", submitted: "En revisión", approved: "Aprobado", released: "Desembolsado" } as Record<string, string>)[milestone.status] ?? milestone.status}</p></div><p className="font-semibold">{currency.format(milestone.amount_cop)}</p></div>{latest?.review_note && <p className="mt-3 text-sm text-zinc-700">Observación de la fundación: {latest.review_note}</p>}{isOwner && milestone.status === "pending" && <EvidenceUpload milestoneId={milestone.id} onSubmitted={() => void load()} />}</li>;
      })}</ol>
      <div className="mt-8 rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{campaign.escrow_contract_id ? "La campaña tiene un escrow asociado. La consulta de sus movimientos está en desarrollo." : "El escrow todavía no está configurado. Esta campaña aún no recibe donaciones."}</div>
    </>}
  </main>;
}
