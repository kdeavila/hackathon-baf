"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { campaignStatus, formatCop, organizationStatus } from "@/lib/domain/status";
import { describeError, signAndSubmit, stellarApi } from "@/lib/stellar/operations";
import { SEAL_EMISSION_ID, shortAddress } from "@/lib/stellar/public";
import { Badge, button, Card, Empty, Field, input, Notice, Page, PageHeader, Stat } from "@/components/ui";

type Organization = { id: string; name: string; status: string; created_at: string; wallet_address: string | null };
type SealStatus = "valid" | "absent" | "mismatch" | "unknown";
type Campaign = { id: string; title: string; status: string; target_cop: number; organization_id: string; escrow_contract_id: string | null };
type Evidence = { id: string; milestone_id: string; storage_path: string; created_at: string };
type Milestone = { id: string; description: string; campaign_id: string };
type Filter = "all" | "pending" | "active" | "revoked";

const sections = [
  { href: "#organizaciones", label: "Organizaciones" },
  { href: "#evidencias", label: "Evidencias" },
  { href: "#campanas", label: "Campañas" },
];
const sealLabel: Record<SealStatus, string> = {
  valid: "vigente",
  absent: "sin emitir",
  mismatch: "emitido para otra wallet",
  unknown: "no se pudo comprobar",
};
const formatDate = (value: string) => new Date(value).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });

export default function AdminDashboard() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [seals, setSeals] = useState<Record<string, SealStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const [orgResult, campaignResult, evidenceResult, milestoneResult] = await Promise.all([
        supabase.from("organizations").select("id,name,status,created_at,wallet_address").order("created_at", { ascending: false }),
        supabase.from("campaigns").select("id,title,status,target_cop,organization_id,escrow_contract_id").order("created_at", { ascending: false }),
        supabase.from("evidence").select("id,milestone_id,storage_path,created_at").eq("status", "pending").order("created_at"),
        supabase.from("milestones").select("id,description,campaign_id"),
      ]);
      if (orgResult.error || campaignResult.error || evidenceResult.error || milestoneResult.error) throw orgResult.error ?? campaignResult.error ?? evidenceResult.error ?? milestoneResult.error;
      setOrganizations(orgResult.data ?? []);
      setCampaigns(campaignResult.data ?? []);
      setEvidence(evidenceResult.data ?? []);
      setMilestones(milestoneResult.data ?? []);
      setMessage("");
      // El estado del sello no está en la base de datos: se comprueba en Stellar.
      const checks = await Promise.all((orgResult.data ?? []).filter((org) => org.wallet_address).map(async (org) => {
        const query = new URLSearchParams({ organizationId: org.id, organizationAddress: org.wallet_address ?? "", emissionId: SEAL_EMISSION_ID });
        const status = await stellarApi<{ status: SealStatus }>(`/api/seals/verify?${query}`).then((result) => result.status, () => "unknown" as const);
        return [org.id, status] as const;
      }));
      setSeals(Object.fromEntries(checks));
    } catch {
      setMessage("No fue posible cargar el tablero. Comprueba la conexión y vuelve a intentarlo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  /**
   * Habilitar firma primero el sello en Stellar (si la organización tiene wallet)
   * y luego registra la habilitación. Revocar retira el sello y después la habilitación.
   */
  async function changeStatus(org: Organization, status: "active" | "revoked") {
    setBusy(org.id);
    setMessage("");
    try {
      if (status === "active" && org.wallet_address && seals[org.id] !== "valid") {
        await signAndSubmit("seals", "issue", { organizationId: org.id, organizationAddress: org.wallet_address, emissionId: SEAL_EMISSION_ID });
      }
      if (status === "revoked" && (seals[org.id] === "valid" || seals[org.id] === "mismatch")) {
        await signAndSubmit("seals", "revoke", { organizationId: org.id });
      }
    } catch (error) {
      setMessage(`El sello no cambió en Stellar, así que la habilitación tampoco. ${describeError(error)}`);
      setBusy(null);
      return;
    }
    try {
      const { error } = await createClient().rpc("set_organization_status", { p_organization_id: org.id, p_status: status });
      if (error) throw error;
      await load();
    } catch { setMessage("El sello cambió en Stellar, pero no fue posible actualizar la habilitación. Inténtalo de nuevo."); }
    finally { setBusy(null); }
  }

  async function showFile(item: Evidence) {
    setBusy(item.id);
    setMessage("");
    try {
      const { data, error } = await createClient().storage.from("evidencias").createSignedUrl(item.storage_path, 60);
      if (error || !data) throw error ?? new Error("Archivo no disponible");
      setFileUrls((current) => ({ ...current, [item.id]: data.signedUrl }));
    } catch { setMessage("No fue posible abrir el archivo de evidencia."); }
    finally { setBusy(null); }
  }

  async function review(item: Evidence, decision: "approved" | "rejected") {
    setBusy(item.id);
    setMessage("");
    try {
      const { error } = await createClient().rpc("review_evidence", { p_evidence_id: item.id, p_decision: decision, p_note: notes[item.id] || null });
      if (error) throw error;
      await load();
    } catch { setMessage("No fue posible registrar la revisión. Actualiza la página e inténtalo de nuevo."); }
    finally { setBusy(null); }
  }

  const visible = useMemo(() => filter === "all" ? organizations : organizations.filter((org) => org.status === filter), [filter, organizations]);
  const pending = organizations.filter((org) => org.status === "pending").length;
  const active = organizations.filter((org) => org.status === "active").length;

  return (
    <Page width="wide">
      <PageHeader
        eyebrow="Fundación Reciclando Sonrisas"
        title="Tablero de fundación"
        description="Habilita organizaciones y firma su sello, revisa las evidencias de sus hitos y consulta sus campañas. Los hitos se aprueban y liberan en la página de cada campaña."
        actions={<button onClick={() => void load()} className={button.secondary}>Actualizar datos</button>}
      />
      <nav aria-label="Secciones del tablero" className="mt-5 flex flex-wrap gap-2">
        {sections.map((section) => (
          <a key={section.href} href={section.href} className="rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold hover:bg-emerald-50">
            {section.label}
          </a>
        ))}
      </nav>
      {message && <Notice tone="error">{message}</Notice>}

      <div className="mt-7 grid gap-px overflow-hidden rounded-xl border border-line-strong bg-line-strong sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Organizaciones registradas" value={loading ? "…" : organizations.length} hint="En la plataforma" />
        <Stat label="Pendientes de revisión" value={loading ? "…" : pending} hint="Requieren decisión" />
        <Stat label="Organizaciones habilitadas" value={loading ? "…" : active} hint="Pueden crear campañas" />
        <Stat label="Evidencias por revisar" value={loading ? "…" : evidence.length} hint="Enviadas por las organizaciones" />
      </div>

      <Card
        id="organizaciones"
        title="Organizaciones"
        description="Al habilitar firmarás con Varial el Sello Renova de la organización en Stellar. Revocar lo retira."
        actions={
          <label className="text-sm font-semibold">
            Estado
            <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="ml-2 rounded-lg border border-line-strong bg-white px-3 py-2 font-normal">
              <option value="all">Todas</option>
              <option value="pending">Pendientes</option>
              <option value="active">Habilitadas</option>
              <option value="revoked">Revocadas</option>
            </select>
          </label>
        }
      >
        {loading ? <Empty>Cargando organizaciones…</Empty> : visible.length === 0 ? <Empty>No hay organizaciones para este estado.</Empty> : (
          <ul className="divide-y divide-line">
            {visible.map((org) => {
              const status = organizationStatus(org.status);
              return (
                <li key={org.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
                  <div>
                    <p className="font-semibold">{org.name}</p>
                    <p className="mt-1 text-sm text-muted">Registrada el {formatDate(org.created_at)}</p>
                    <p className="mt-1 text-sm text-muted">
                      {org.wallet_address
                        ? `Wallet ${shortAddress(org.wallet_address)} · Sello en Stellar: ${sealLabel[seals[org.id] ?? "unknown"]}`
                        : "Sin wallet registrada: no puede tener sello en Stellar ni activar recaudos"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    {(org.status !== "active" || (org.wallet_address && seals[org.id] === "absent")) && (
                      <button disabled={busy !== null} onClick={() => changeStatus(org, "active")} className={button.primary}>
                        {busy === org.id ? "Firmando…" : !org.wallet_address ? "Habilitar sin sello" : org.status === "active" ? "Firmar sello" : "Habilitar y firmar sello"}
                      </button>
                    )}
                    {org.status === "active" && (
                      <button disabled={busy !== null} onClick={() => changeStatus(org, "revoked")} className={button.secondary}>{busy === org.id ? "Guardando…" : "Revocar"}</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card id="evidencias" title="Evidencias por revisar" description="Revisa el archivo y registra tu decisión. Aprobar la evidencia no libera fondos: después aprueba y libera el hito en la página de la campaña.">
        {loading ? <Empty>Cargando evidencias…</Empty> : evidence.length === 0 ? <Empty>No hay evidencias pendientes.</Empty> : (
          <ul className="divide-y divide-line">
            {evidence.map((item) => {
              const milestone = milestones.find((entry) => entry.id === item.milestone_id);
              const campaign = campaigns.find((entry) => entry.id === milestone?.campaign_id);
              return (
                <li key={item.id} className="space-y-4 p-6">
                  <div>
                    <p className="font-semibold">{milestone?.description ?? "Hito"}</p>
                    <p className="mt-1 text-sm text-muted">
                      {campaign ? <Link href={`/campanas/${campaign.id}`} className={button.link}>{campaign.title}</Link> : "Campaña"} · Enviada el {formatDate(item.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-4">
                    {fileUrls[item.id] && <a href={fileUrls[item.id]} target="_blank" rel="noopener noreferrer" className={button.link}>Abrir archivo privado</a>}
                    <button disabled={busy !== null} onClick={() => showFile(item)} className={button.link}>{fileUrls[item.id] ? "Renovar enlace (válido 60 segundos)" : "Preparar enlace del archivo"}</button>
                  </div>
                  <Field label="Observación para la organización (opcional)">
                    <textarea value={notes[item.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} rows={2} className={input} />
                  </Field>
                  <div className="flex flex-wrap gap-3">
                    <button disabled={busy !== null} onClick={() => review(item, "approved")} className={button.primary}>Aprobar evidencia</button>
                    <button disabled={busy !== null} onClick={() => review(item, "rejected")} className={button.secondary}>Solicitar corrección</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card id="campanas" title="Campañas" description="Abre una campaña para ver su recaudo en Stellar y aprobar o liberar sus hitos.">
        {loading ? <Empty>Cargando campañas…</Empty> : campaigns.length === 0 ? <Empty>Todavía no hay campañas registradas.</Empty> : (
          <ul className="divide-y divide-line">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
                <div>
                  <Link href={`/campanas/${campaign.id}`} className={button.link}>{campaign.title}</Link>
                  <p className="mt-1 text-sm text-muted">{organizations.find((org) => org.id === campaign.organization_id)?.name ?? "Organización"} · {campaignStatus(campaign.status).label}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">{formatCop(campaign.target_cop)}</p>
                  <Link href={`/campanas/${campaign.id}`} className="mt-1 inline-block text-xs font-semibold text-emerald-800 underline underline-offset-4">Ver recaudo e hitos</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-6 text-xs leading-5 text-muted">
        Las organizaciones, campañas y evidencias provienen de los registros de la plataforma. Los sellos, donaciones y liberaciones se leen de Stellar testnet.
      </p>
    </Page>
  );
}
