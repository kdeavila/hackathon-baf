"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { campaignStatus, formatCop, milestoneStatus } from "@/lib/domain/status";
import EvidenceUpload from "@/components/EvidenceUpload";
import { useSession } from "@/components/SessionProvider";
import { Badge, button, Card, Notice, Page, PageHeader } from "@/components/ui";

type Campaign = { title: string; description: string; target_cop: number; status: string; escrow_contract_id: string | null; organization_id: string };
type Milestone = { id: string; position: number; description: string; amount_cop: number; status: string };
type Evidence = { milestone_id: string; status: string; review_note: string | null; created_at: string };

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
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

  const back = session.status !== "ready" ? { href: "/", label: "Volver al inicio" }
    : session.isAdmin ? { href: "/admin", label: "Volver al tablero" }
    : { href: "/organizacion", label: "Volver a mi organización" };

  return (
    <Page>
      <Link href={back.href} className={button.link}>{back.label}</Link>
      {message && <Notice>{message}</Notice>}
      {campaign && (
        <>
          <div className="mt-5">
            <PageHeader title={campaign.title} description={campaign.description} actions={<Badge tone={campaignStatus(campaign.status).tone}>{campaignStatus(campaign.status).label}</Badge>} />
          </div>

          <Card title="Meta de financiación">
            <p className="p-6 text-3xl font-bold tabular-nums">{formatCop(campaign.target_cop)}</p>
          </Card>

          <Card title="Hitos y entregables" description="Cada hito requiere evidencia y la revisión de la fundación.">
            <ol className="divide-y divide-line">
              {milestones.map((milestone) => {
                const latest = evidence.find((item) => item.milestone_id === milestone.id);
                const status = milestoneStatus(milestone.status);
                return (
                  <li key={milestone.id} className="px-6 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">{milestone.position}. {milestone.description}</p>
                        <p className="mt-2"><Badge tone={status.tone}>{status.label}</Badge></p>
                      </div>
                      <p className="font-semibold tabular-nums">{formatCop(milestone.amount_cop)}</p>
                    </div>
                    {latest?.review_note && <p className="mt-3 text-sm text-muted">Observación de la fundación: {latest.review_note}</p>}
                    {isOwner && milestone.status === "pending" && <EvidenceUpload milestoneId={milestone.id} onSubmitted={() => void load()} />}
                  </li>
                );
              })}
            </ol>
          </Card>

          <Notice tone="warning">
            {campaign.escrow_contract_id
              ? "La campaña tiene un escrow asociado. La consulta de sus movimientos está en desarrollo."
              : "El escrow todavía no está configurado. Esta campaña aún no recibe donaciones."}
          </Notice>
        </>
      )}
    </Page>
  );
}
