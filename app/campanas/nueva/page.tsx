"use client";

import { useState } from "react";
import Link from "next/link";
import { validateCampaign, type CampaignDraft } from "@/lib/domain/campaign";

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

export default function NewCampaignPage() {
  const [campaign, setCampaign] = useState(initialCampaign);
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateCampaign(campaign) : [];

  function updateMilestone(index: number, field: "description" | "amount", value: string) {
    setCampaign((current) => ({
      ...current,
      milestones: current.milestones.map((milestone, i) =>
        i === index ? { ...milestone, [field]: field === "amount" ? Number(value) : value } : milestone,
      ),
    }));
    setSubmitted(false);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 text-zinc-900">
      <Link href="/" className="text-sm font-semibold text-emerald-800 underline">Volver al inicio</Link>
      <h1 className="mt-8 text-3xl font-bold">Preparar una campaña</h1>
      <p className="mt-3 text-zinc-700">Ejemplo de demostración: los datos solo permanecen en esta pantalla. Aún no se guardan ni crean un escrow.</p>

      <form className="mt-8 space-y-6" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
        <label className="block font-semibold">
          Nombre de la campaña
          <input className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" value={campaign.title} onChange={(event) => { setCampaign({ ...campaign, title: event.target.value }); setSubmitted(false); }} />
        </label>
        <label className="block font-semibold">
          Descripción
          <textarea className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" rows={3} value={campaign.description} onChange={(event) => { setCampaign({ ...campaign, description: event.target.value }); setSubmitted(false); }} />
        </label>
        <label className="block font-semibold">
          Meta en pesos colombianos
          <input className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" type="number" min="1" step="1" value={campaign.target} onChange={(event) => { setCampaign({ ...campaign, target: Number(event.target.value) }); setSubmitted(false); }} />
        </label>

        <fieldset className="space-y-5 border-t border-zinc-300 pt-6">
          <legend className="px-1 text-xl font-bold">Hitos de la campaña</legend>
          <p className="text-sm text-zinc-700">Los montos deben sumar la meta. Este ejemplo no convierte pesos a activos digitales.</p>
          {campaign.milestones.map((milestone, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
              <label className="font-semibold">Hito {index + 1}
                <input className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" value={milestone.description} onChange={(event) => updateMilestone(index, "description", event.target.value)} />
              </label>
              <label className="font-semibold">Monto COP
                <input className="mt-2 w-full rounded border border-zinc-400 bg-white p-3 font-normal" type="number" min="1" step="1" value={milestone.amount} onChange={(event) => updateMilestone(index, "amount", event.target.value)} />
              </label>
              <button type="button" className="rounded border border-zinc-400 px-3 py-3 text-sm font-semibold" onClick={() => { setCampaign({ ...campaign, milestones: campaign.milestones.filter((_, i) => i !== index) }); setSubmitted(false); }} aria-label={`Eliminar hito ${index + 1}`}>
                Eliminar
              </button>
            </div>
          ))}
          <button type="button" className="rounded border border-emerald-800 px-4 py-2 font-semibold text-emerald-800" onClick={() => { setCampaign({ ...campaign, milestones: [...campaign.milestones, { description: "", amount: 0 }] }); setSubmitted(false); }}>
            Agregar hito
          </button>
        </fieldset>

        <button className="rounded bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800" type="submit">Validar ejemplo</button>
        {submitted && <div role="status" className="rounded border border-zinc-300 bg-white p-4">
          {errors.length === 0 ? <p>Los datos son válidos. El guardado y la creación del escrow están pendientes.</p> : <><p>Revisa los siguientes campos:</p><ul className="mt-2 list-disc pl-6">{errors.map((error, index) => <li key={`${error.field}-${index}`}>{error.field}: {error.message}</li>)}</ul></>}
        </div>}
      </form>
    </main>
  );
}
