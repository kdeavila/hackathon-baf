"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { campaignStatus, formatCop, organizationStatus } from "@/lib/domain/status";
import { Badge, button, Card, Empty, Field, input, Notice, Page, PageHeader } from "@/components/ui";

type Organization = { id: string; name: string; status: string };
type Campaign = { id: string; title: string; status: string; target_cop: number };

export default function OrganizationSpace() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase.from("organizations").select("id,name,status").eq("owner_user_id", user.id).order("created_at");
      if (error) throw error;
      setOrganizations(data ?? []);
      const ids = (data ?? []).map((organization) => organization.id);
      if (ids.length) {
        const { data: items, error: campaignError } = await supabase.from("campaigns").select("id,title,status,target_cop").in("organization_id", ids).order("created_at", { ascending: false });
        if (campaignError) throw campaignError;
        setCampaigns(items ?? []);
      }
      setMessage("");
    } catch {
      setMessage("No fue posible cargar las organizaciones. Revisa la conexión y las migraciones.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("register_organization", { p_name: name });
      if (error) throw error;
      setName("");
      await load();
    } catch {
      setMessage("No fue posible registrar la organización. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const canCreate = organizations.some((organization) => organization.status === "active");

  return (
    <Page>
      <PageHeader
        eyebrow="Espacio de la organización"
        title="Tu organización"
        description="La fundación revisa cada organización y decide su habilitación. Con una organización habilitada puedes crear campañas."
      />
      {message && <Notice tone="error">{message}</Notice>}

      <Card title="Organizaciones" description="Estado de la habilitación de cada organización que registraste.">
        {loading ? <Empty>Cargando organizaciones…</Empty> : organizations.length === 0 ? <Empty>Aún no tienes organizaciones registradas.</Empty> : (
          <ul className="divide-y divide-line">
            {organizations.map((organization) => {
              const status = organizationStatus(organization.status);
              return (
                <li key={organization.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
                  <span className="font-semibold">{organization.name}</span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title="Tus campañas"
        description="Borradores y campañas de tus organizaciones."
        actions={canCreate && <Link href="/campanas/nueva" className={button.primary}>Crear campaña</Link>}
      >
        {!loading && !canCreate && (
          <div className="px-6">
            <Notice tone="warning">
              Para crear una campaña, una organización debe estar habilitada por la fundación. Si ya solicitaste la habilitación, espera la
              revisión o consulta con la fundación.
            </Notice>
          </div>
        )}
        {campaigns.length === 0 ? <Empty>Aún no tienes campañas registradas.</Empty> : (
          <ul className="divide-y divide-line">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
                <div>
                  <Link href={`/campanas/${campaign.id}`} className={button.link}>{campaign.title}</Link>
                  <p className="mt-1 text-sm text-muted">{formatCop(campaign.target_cop)}</p>
                </div>
                <Badge tone={campaignStatus(campaign.status).tone}>{campaignStatus(campaign.status).label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Registrar organización" description="Al registrarla queda pendiente hasta que la fundación la revise.">
        <form onSubmit={register} className="space-y-4 p-6">
          <Field label="Nombre de la organización">
            <input required value={name} onChange={(event) => setName(event.target.value)} className={input} />
          </Field>
          <button disabled={busy} className={button.primary}>{busy ? "Registrando…" : "Solicitar habilitación"}</button>
        </form>
      </Card>
    </Page>
  );
}
