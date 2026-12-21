"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { describeError, stellarApi } from "@/lib/stellar/operations";
import { ProgressBar } from "@/components/stellar/EscrowView";
import { Badge, button, Notice, Page, PageHeader } from "@/components/ui";
import type { EscrowState } from "@/lib/trustless/escrow";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; escrows: EscrowState[] };

/** Recaudos activos, leídos de Stellar. No requiere cuenta. */
export default function ActiveCampaignsPage() {
  const [load, setLoad] = useState<Load>({ state: "loading" });

  useEffect(() => {
    void stellarApi<{ escrows: EscrowState[] }>("/api/escrow")
      .then(({ escrows }) => setLoad({ state: "ready", escrows }))
      .catch((error) => setLoad({ state: "error", message: describeError(error) }));
  }, []);

  return (
    <Page width="wide">
      <PageHeader
        eyebrow="Transparencia"
        title="Campañas con recaudo activo"
        description="Cada campaña tiene un contrato de custodia en Stellar testnet. Solo aparecen las de organizaciones con Sello Renova vigente; la fundación aprueba y libera cada hito."
      />
      {load.state === "loading" && <p role="status" className="mt-8 text-sm text-muted">Consultando los recaudos en Stellar…</p>}
      {load.state === "error" && <Notice tone="error">{load.message}</Notice>}
      {load.state === "ready" && load.escrows.length === 0 && <Notice>Todavía no hay campañas con recaudo activo.</Notice>}
      {load.state === "ready" && load.escrows.length > 0 && (
        <ul className="mt-8 grid gap-6 md:grid-cols-2">
          {load.escrows.map((escrow) => {
            const released = escrow.milestones.filter((milestone) => milestone.released).length;
            return (
              <li key={escrow.contractId} className="flex flex-col rounded-xl border border-line-strong bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="text-xl font-bold">{escrow.title}</h2>
                  <Badge tone="success">Sello Renova vigente</Badge>
                </div>
                <p className="mt-2 flex-1 text-sm text-muted">{escrow.description}</p>
                <div className="mt-5"><ProgressBar escrow={escrow} /></div>
                <p className="mt-3 text-sm text-muted">{released} de {escrow.milestones.length} hitos con fondos liberados</p>
                <Link href={`/donar/${escrow.contractId}`} className={`${button.primary} mt-5 w-fit`}>Ver y donar</Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-8 text-xs text-muted">Los montos están en USDC de testnet: no tienen valor ni representan una conversión desde pesos.</p>
    </Page>
  );
}
