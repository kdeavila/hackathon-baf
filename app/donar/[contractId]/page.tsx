"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { describeError, stellarApi } from "@/lib/stellar/operations";
import DonationForm from "@/components/stellar/DonationForm";
import EscrowView from "@/components/stellar/EscrowView";
import { button, Card, Notice, Page, PageHeader } from "@/components/ui";
import type { EscrowState } from "@/lib/trustless/escrow";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; escrow: EscrowState };

/** Página pública de un recaudo: estado leído de Stellar y donación con Varial. */
export default function DonatePage() {
  const { contractId } = useParams<{ contractId: string }>();
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const refresh = useCallback(async () => {
    try {
      setLoad({ state: "ready", escrow: await stellarApi<EscrowState>(`/api/escrow/${contractId}`) });
    } catch (error) {
      setLoad({ state: "error", message: describeError(error) });
    }
  }, [contractId]);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  /** Tras donar, el indexador tarda unos segundos: se vuelve a leer un par de veces. */
  const afterDonation = useCallback(() => {
    [2500, 7000].forEach((delay) => setTimeout(() => void refresh(), delay));
  }, [refresh]);

  const escrow = load.state === "ready" ? load.escrow : null;
  const trusted = escrow?.verification.foundationControls === true && escrow.verification.organizationSeal === true;
  const complete = escrow !== null && escrow.milestones.length > 0 && escrow.milestones.every((milestone) => milestone.released);

  return (
    <Page>
      <Link href="/campanas" className={button.link}>Todas las campañas</Link>
      {load.state === "loading" && <p role="status" className="mt-8 text-sm text-muted">Consultando el recaudo en Stellar…</p>}
      {load.state === "error" && <Notice tone="error">{load.message}</Notice>}
      {escrow && (
        <>
          <div className="mt-5"><PageHeader eyebrow="Recaudo en Stellar testnet" title={escrow.title} description={escrow.description} /></div>
          {!trusted && (
            <Notice tone="error">
              Este contrato no cumple las condiciones de Renova: {escrow.verification.foundationControls ? "" : "la fundación no es quien aprueba y libera sus fondos. "}
              {escrow.verification.organizationSeal === true ? "" : "No pudimos comprobar que la organización tenga un Sello Renova vigente. "}
              Por seguridad no se aceptan donaciones desde esta página.
            </Notice>
          )}
          <Card title="Avance y uso de los fondos" description="La fundación revisa la evidencia de cada hito antes de liberar su parte.">
            <EscrowView escrow={escrow} />
          </Card>
          {trusted && !complete && (
            <Card title="Donar" description="Conecta tu wallet Varial en testnet. No necesitas una cuenta en Renova y la aplicación nunca ve tus claves.">
              <DonationForm contractId={escrow.contractId} assetCode={escrow.asset.code} onDonated={afterDonation} />
            </Card>
          )}
          {complete && <Notice>Todos los hitos de esta campaña ya fueron liberados. El recaudo terminó.</Notice>}
        </>
      )}
    </Page>
  );
}
