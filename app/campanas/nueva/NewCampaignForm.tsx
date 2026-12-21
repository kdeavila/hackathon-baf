"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { validateCampaign, type CampaignDraft } from "@/lib/domain/campaign";
import { createClient } from "@/lib/supabase/browser";
import { button, Card, Field, input, Notice, Page, PageHeader } from "@/components/ui";

const initialCampaign: CampaignDraft = {
  title: "Tambores para nuestra comunidad",
  description: "Dotación de tambores y equipo de sonido para una iniciativa comunitaria.",
  asset: "COP",
  target: 1000000,
  milestones: [
    { description: "Compra inicial de tambores", amount: 500000 },
    { description: "Compra de accesorios", amount: 250000 },
    { description: "Compra de equipo de sonido", amount: 250000 },
  ],
};

export default function NewCampaignForm() {
  const router = useRouter();
  const [campaign, setCampaign] = useState(initialCampaign);
  const [submitted, setSubmitted] = useState(false);
  const [organizations, setOrganizations] = useState<{ id: string; name: string }[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [message, setMessage] = useState("Cargando organizaciones habilitadas…");
  const [busy, setBusy] = useState(false);
  const errors = submitted ? validateCampaign(campaign) : [];

  useEffect(() => {
    async function load() {
      try {
        const client = createClient();
        const { data: { user } } = await client.auth.getUser();
        if (!user) return;
        const { data, error } = await client.from("organizations").select("id,name").eq("owner_user_id", user.id).eq("status", "active");
        if (error) throw error;
        setOrganizations(data ?? []);
        if (data?.length) { setOrganizationId(data[0].id); setMessage(""); }
        else setMessage("Necesitas una organización habilitada por la fundación para crear campañas.");
      } catch { setMessage("No fue posible cargar las organizaciones. Revisa la conexión."); }
    }
    void load();
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (validateCampaign(campaign).length || !organizationId) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await createClient().rpc("create_campaign", {
        p_organization_id: organizationId,
        p_title: campaign.title,
        p_description: campaign.description,
        p_target_cop: campaign.target,
        p_milestones: campaign.milestones.map((m) => ({ description: m.description, amount_cop: m.amount })),
      });
      if (error || !data) throw error ?? new Error("No se recibió la campaña");
      // La campaña queda guardada; en su página se activa de inmediato el recaudo con Varial.
      router.push(`/campanas/${data}?activar=1`);
    } catch { setMessage("No fue posible guardar la campaña. Comprueba la habilitación e inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  function update(changes: Partial<CampaignDraft>) {
    setCampaign((current) => ({ ...current, ...changes }));
    setSubmitted(false);
  }

  function updateMilestone(index: number, field: "description" | "amount", value: string) {
    update({
      milestones: campaign.milestones.map((milestone, i) =>
        i === index ? { ...milestone, [field]: field === "amount" ? Number(value) : value } : milestone,
      ),
    });
  }

  return (
    <Page>
      <PageHeader
        eyebrow="Espacio de la organización"
        title="Preparar una campaña"
        description="Define la meta y los hitos. Al guardar te pediremos firmar con Varial para activar el recaudo en Stellar."
      />
      {message && <Notice tone="warning">{message}</Notice>}

      <form onSubmit={save}>
        <Card title="Datos de la campaña">
          <div className="space-y-5 p-6">
            <Field label="Organización habilitada">
              <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} className={input}>
                {!organizations.length && <option value="">No hay organizaciones habilitadas</option>}
                {organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </Field>
            <Field label="Nombre de la campaña">
              <input className={input} value={campaign.title} onChange={(event) => update({ title: event.target.value })} />
            </Field>
            <Field label="Descripción">
              <textarea className={input} rows={3} value={campaign.description} onChange={(event) => update({ description: event.target.value })} />
            </Field>
            <Field label="Meta en pesos colombianos">
              <input className={input} type="number" min="1" step="1" value={campaign.target} onChange={(event) => update({ target: Number(event.target.value) })} />
            </Field>
          </div>
        </Card>

        <Card title="Hitos de la campaña" description="Los montos deben sumar la meta. Este formulario no convierte pesos a activos digitales.">
          <div className="space-y-5 p-6">
            {campaign.milestones.map((milestone, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
                <Field label={`Hito ${index + 1}`}>
                  <input className={input} value={milestone.description} onChange={(event) => updateMilestone(index, "description", event.target.value)} />
                </Field>
                <Field label="Monto COP">
                  <input className={input} type="number" min="1" step="1" value={milestone.amount} onChange={(event) => updateMilestone(index, "amount", event.target.value)} />
                </Field>
                <button type="button" className={button.secondary} onClick={() => update({ milestones: campaign.milestones.filter((_, i) => i !== index) })} aria-label={`Eliminar hito ${index + 1}`}>
                  Eliminar
                </button>
              </div>
            ))}
            <button type="button" className={button.secondary} onClick={() => update({ milestones: [...campaign.milestones, { description: "", amount: 0 }] })}>
              Agregar hito
            </button>
          </div>
        </Card>

        {submitted && errors.length > 0 && (
          <Notice tone="error">
            <p className="font-semibold">Revisa los siguientes campos:</p>
            <ul className="mt-2 list-disc pl-6">{errors.map((error, index) => {
              const milestone = /^milestones\.(\d+)\./.exec(error.field);
              return <li key={`${error.field}-${index}`}>{milestone ? `Hito ${Number(milestone[1]) + 1}: ` : ""}{error.message}</li>;
            })}</ul>
          </Notice>
        )}
        <button disabled={busy || !organizationId} className={`${button.primary} mt-6`} type="submit">{busy ? "Guardando…" : "Guardar y activar recaudo"}</button>
      </form>
    </Page>
  );
}
