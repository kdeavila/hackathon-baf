"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { campaignStatus, formatCop, organizationStatus } from "@/lib/domain/status";
import { describeError } from "@/lib/stellar/operations";
import { looksLikeAccount } from "@/lib/stellar/public";
import { connectWallet } from "@/lib/stellar/wallet";
import SealCertificate from "@/components/stellar/SealCertificate";
import { Badge, button, Card, Empty, Field, input, Notice, Page, PageHeader } from "@/components/ui";

type Organization = { id: string; name: string; status: string; wallet_address: string | null };
type Campaign = { id: string; title: string; status: string; target_cop: number };

export default function OrganizationSpace() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [name, setName] = useState("");
  const [wallet, setWallet] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase.from("organizations").select("id,name,status,wallet_address").eq("owner_user_id", user.id).order("created_at");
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

  async function fillFromVarial() {
    setFormMessage("");
    try {
      setWallet(await connectWallet());
    } catch (error) {
      setFormMessage(describeError(error));
    }
  }

  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!looksLikeAccount(wallet.trim())) {
      setFormMessage("Escribe la dirección pública de la wallet: 56 caracteres que empiezan por G. Cópiala desde Varial o usa el botón \"Usar mi wallet Varial\".");
      return;
    }
    setBusy(true);
    setFormMessage("");
    try {
      const { error } = await createClient().rpc("register_organization", { p_name: name, p_wallet_address: wallet.trim() });
      if (error) throw error;
      setName("");
      setWallet("");
      await load();
    } catch {
      setFormMessage("No fue posible registrar la organización. Inténtalo de nuevo.");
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
        description="La fundación revisa cada organización y firma su Sello Renova en Stellar. Con el sello vigente puedes crear campañas y activar su recaudo."
      />
      {message && <Notice tone="error">{message}</Notice>}

      <section aria-label="Sello Renova" className="mt-8 space-y-6">
        {loading && <p role="status" className="text-sm text-muted">Cargando organizaciones…</p>}
        {!loading && organizations.length === 0 && (
          <Notice>Aún no tienes organizaciones registradas. Registra la tuya al final de esta página para solicitar la habilitación.</Notice>
        )}
        {organizations.map((organization) => (
          <div key={organization.id}>
            <SealCertificate organization={organization} />
            <p className="mt-2 text-sm text-muted">
              Estado administrativo: <Badge tone={organizationStatus(organization.status).tone}>{organizationStatus(organization.status).label}</Badge>
            </p>
          </div>
        ))}
      </section>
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

      <Card title="Registrar organización" description="Al registrarla queda pendiente hasta que la fundación la revise y firme su sello.">
        <form onSubmit={register} className="space-y-4 p-6">
          <Field label="Nombre de la organización">
            <input required value={name} onChange={(event) => setName(event.target.value)} className={input} />
          </Field>
          <Field label="Wallet de Stellar de la organización" hint="A esta wallet se emite el sello y llegan los fondos de cada hito, así que debe tener habilitado el activo USDC (trustline). No puede cambiarse después.">
            <input required value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="G…" className={`${input} font-mono text-sm`} />
          </Field>
          <button type="button" onClick={() => void fillFromVarial()} className={button.secondary}>Usar mi wallet Varial</button>
          <div><button disabled={busy} className={button.primary}>{busy ? "Registrando…" : "Solicitar habilitación"}</button></div>
          {formMessage && <Notice tone="error">{formMessage}</Notice>}
        </form>
      </Card>
    </Page>
  );
}
