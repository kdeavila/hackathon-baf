"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { describeError, signAndSubmit, stellarApi } from "@/lib/stellar/operations";
import { COP_PER_TEST_UNIT, copToTestAsset, shortAddress, TEST_ASSET_CODE } from "@/lib/stellar/public";
import { formatCop } from "@/lib/domain/status";
import EscrowView, { TransactionResult } from "@/components/stellar/EscrowView";
import { button, Card, Empty, Notice } from "@/components/ui";
import type { Submitted } from "@/lib/stellar/operations";
import type { EscrowMilestoneState, EscrowState } from "@/lib/trustless/escrow";

export type CampaignEscrowProps = {
  campaign: { id: string; title: string; description: string };
  /** Hitos de la campaña en orden; `status` es el de la revisión de evidencias. */
  milestones: Array<{ position: number; description: string; amount_cop: number; status: string }>;
  organization: { id: string; wallet_address: string | null } | null;
  /** "owner": organización dueña. "foundation": fundación. "viewer": solo consulta. */
  role: "owner" | "foundation" | "viewer";
};

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; escrow: EscrowState | null };

/** Recaudo en Stellar de una campaña y las acciones que corresponden a cada rol. */
export default function CampaignEscrow({ campaign, milestones, organization, role }: CampaignEscrowProps) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ label: string; tx: Submitted } | null>(null);
  const autoStarted = useRef(false);
  const wallet = organization?.wallet_address ?? null;

  const refresh = useCallback(async () => {
    if (!wallet) return null;
    const query = new URLSearchParams({ organizationAddress: wallet });
    const { escrow } = await stellarApi<{ escrow: EscrowState | null }>(`/api/escrow/campaign/${campaign.id}?${query}`);
    setLoad({ state: "ready", escrow });
    return escrow;
  }, [campaign.id, wallet]);

  useEffect(() => {
    void Promise.resolve().then(refresh).catch((cause) => setLoad({ state: "error", message: describeError(cause) }));
  }, [refresh]);

  /** Ejecuta una operación firmada y vuelve a leer el estado desde la red. */
  const run = useCallback(async (key: string, label: string, action: string, body: unknown, changed: (escrow: EscrowState | null) => boolean) => {
    setBusy(key);
    setError("");
    setResult(null);
    try {
      const tx = await signAndSubmit("escrow", action, body);
      setResult({ label, tx });
      // El indexador de Trustless Work puede tardar unos segundos en reflejar el cambio.
      for (let attempt = 0; attempt < 6; attempt += 1) {
        if (changed(await refresh().catch(() => null))) break;
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(null);
    }
  }, [refresh]);

  const activate = useCallback(() => {
    if (!organization || !wallet) return;
    void run("activate", "Recaudo activado", "create", {
      campaignId: campaign.id,
      title: campaign.title.slice(0, 120),
      description: campaign.description.slice(0, 500),
      organizationId: organization.id,
      organizationAddress: wallet,
      milestones: milestones.map((milestone) => ({ description: milestone.description.slice(0, 200), amount: copToTestAsset(milestone.amount_cop) })),
    }, (escrow) => escrow !== null);
  }, [campaign, milestones, organization, run, wallet]);

  const escrow = load.state === "ready" ? load.escrow : null;
  const canActivate = role === "owner" && load.state === "ready" && escrow === null;

  // Al crear la campaña se llega con ?activar=1: el recaudo se activa de inmediato.
  useEffect(() => {
    if (!canActivate || autoStarted.current) return;
    autoStarted.current = true;
    if (new URLSearchParams(window.location.search).get("activar") === "1") {
      window.history.replaceState(null, "", window.location.pathname);
      void Promise.resolve().then(activate);
    }
  }, [activate, canActivate]);

  function foundationAction(milestone: EscrowMilestoneState) {
    if (role !== "foundation" || !escrow || milestone.released) return null;
    const reviewed = milestones[milestone.index]?.status;
    const body = { contractId: escrow.contractId, milestoneIndex: milestone.index };
    if (!milestone.approved) {
      if (reviewed !== "approved") return <span className="text-xs text-muted">Aprueba primero su evidencia</span>;
      return (
        <button disabled={busy !== null} onClick={() => void run(`approve-${milestone.index}`, "Hito aprobado", "approve", body, (next) => next?.milestones[milestone.index]?.approved === true)} className={button.secondary}>
          {busy === `approve-${milestone.index}` ? "Firmando…" : "Aprobar hito en Stellar"}
        </button>
      );
    }
    const funded = Number(escrow.balance ?? 0) >= Number(milestone.amount ?? Infinity);
    if (!funded) return <span className="text-xs text-muted">Falta recaudo para liberar</span>;
    return (
      <button disabled={busy !== null} onClick={() => void run(`release-${milestone.index}`, "Fondos liberados", "release", body, (next) => next?.milestones[milestone.index]?.released === true)} className={button.primary}>
        {busy === `release-${milestone.index}` ? "Firmando…" : "Liberar fondos"}
      </button>
    );
  }

  return (
    <Card
      title="Recaudo en Stellar"
      description="Las donaciones quedan en un contrato de custodia y se liberan por hitos. Estos datos se leen directamente de la red."
      actions={escrow && <Link href={`/donar/${escrow.contractId}`} className={button.secondary}>Abrir página de donación</Link>}
    >
      {!wallet && <Empty>La organización se registró sin wallet de Stellar, por lo que esta campaña no puede tener un recaudo.</Empty>}
      {wallet && load.state === "loading" && <Empty>Consultando el recaudo en Stellar…</Empty>}
      {wallet && load.state === "error" && <div className="px-6 pb-6"><Notice tone="error">{load.message}</Notice></div>}

      {wallet && load.state === "ready" && !escrow && (
        <div className="p-6">
          {role === "owner" ? (
            <>
              <p className="text-sm text-muted">
                Activa el recaudo firmando con Varial desde la wallet de tu organización ({shortAddress(wallet)}). Los fondos de cada hito llegarán a esa
                wallet cuando la fundación los libere. Tu organización debe tener el Sello Renova vigente.
              </p>
              <ul className="mt-4 divide-y divide-line rounded-lg border border-line text-sm">
                {milestones.map((milestone) => (
                  <li key={milestone.position} className="flex flex-wrap justify-between gap-3 px-4 py-3">
                    <span>{milestone.position}. {milestone.description}</span>
                    <span className="tabular-nums">{formatCop(milestone.amount_cop)} → <strong>{copToTestAsset(milestone.amount_cop)} {TEST_ASSET_CODE}</strong></span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">
                Equivalencia ilustrativa de la demo: {formatCop(COP_PER_TEST_UNIT)} = 1 {TEST_ASSET_CODE} de prueba. No es una tasa de cambio.
              </p>
              <button onClick={activate} disabled={busy !== null} className={`${button.primary} mt-5`}>
                {busy === "activate" ? "Firma en Varial y espera la confirmación…" : "Activar recaudo con Varial"}
              </button>
            </>
          ) : (
            <p className="text-sm text-muted">La organización todavía no ha activado el recaudo de esta campaña. Aún no recibe donaciones.</p>
          )}
        </div>
      )}

      {escrow && <EscrowView escrow={escrow} milestoneAction={foundationAction} />}

      {(error || result) && (
        <div className="space-y-3 border-t border-line p-6">
          {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">{error}</p>}
          {result && <TransactionResult label={result.label} result={result.tx} />}
        </div>
      )}
    </Card>
  );
}
