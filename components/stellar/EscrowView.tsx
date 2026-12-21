import { Badge, button } from "@/components/ui";
import type { Submitted } from "@/lib/stellar/operations";
import type { EscrowMilestoneState, EscrowState } from "@/lib/trustless/escrow";

/** Suma dos montos decimales del activo sin errores de coma flotante. */
function add(a: string, b: string): string {
  const stroops = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole || "0") * BigInt(10_000_000) + BigInt(fraction.padEnd(7, "0").slice(0, 7) || "0");
  };
  const total = stroops(a) + stroops(b);
  const fraction = (total % BigInt(10_000_000)).toString().padStart(7, "0").replace(/0+$/, "");
  return fraction ? `${total / BigInt(10_000_000)}.${fraction}` : (total / BigInt(10_000_000)).toString();
}

/** Lo recaudado es lo que sigue en custodia más lo que ya se liberó. */
export function raised(escrow: EscrowState): string {
  return add(escrow.balance ?? "0", escrow.released);
}

export function progress(escrow: EscrowState): number {
  const target = Number(escrow.target);
  return target > 0 ? Math.min(100, Math.round((Number(raised(escrow)) / target) * 100)) : 0;
}

export function milestoneBadge(milestone: EscrowMilestoneState) {
  if (milestone.released) return <Badge tone="success">Fondos liberados</Badge>;
  if (milestone.approved) return <Badge tone="warning">Aprobado, por liberar</Badge>;
  return <Badge>Pendiente</Badge>;
}

export function ProgressBar({ escrow }: { escrow: EscrowState }) {
  const percent = progress(escrow);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-2xl font-bold tabular-nums">
          {raised(escrow)} <span className="text-base font-semibold text-muted">de {escrow.target} {escrow.asset.code}</span>
        </p>
        <p className="text-sm font-semibold text-emerald-800">{percent} %</p>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del recaudo">
        <div className="h-full rounded-full bg-emerald-700" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Resumen de un recaudo leído de Stellar: avance, custodia, hitos y comprobaciones. */
export default function EscrowView({ escrow, milestoneAction }: { escrow: EscrowState; milestoneAction?: (milestone: EscrowMilestoneState) => React.ReactNode }) {
  return (
    <div>
      <div className="p-6">
        <ProgressBar escrow={escrow} />
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">En custodia del contrato</dt><dd className="mt-1 font-semibold tabular-nums">{escrow.balance ?? "sin dato"} {escrow.asset.code}</dd></div>
          <div><dt className="text-muted">Liberado a la organización</dt><dd className="mt-1 font-semibold tabular-nums">{escrow.released} {escrow.asset.code}</dd></div>
          <div><dt className="text-muted">Red</dt><dd className="mt-1 font-semibold">Stellar testnet · USDC de prueba</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <Badge tone={escrow.verification.foundationControls ? "success" : "danger"}>
            {escrow.verification.foundationControls ? "La fundación aprueba y libera" : "No lo controla la fundación"}
          </Badge>
          <Badge tone={escrow.verification.organizationSeal ? "success" : escrow.verification.organizationSeal === false ? "danger" : "neutral"}>
            {escrow.verification.organizationSeal ? "Organización con Sello Renova vigente" : escrow.verification.organizationSeal === false ? "Organización sin sello vigente" : "Sello sin comprobar"}
          </Badge>
        </div>
      </div>
      <ol className="divide-y divide-line border-t border-line">
        {escrow.milestones.map((milestone) => (
          <li key={milestone.index} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div className="min-w-0">
              <p className="font-semibold">{milestone.index + 1}. {milestone.description}</p>
              <p className="mt-2">{milestoneBadge(milestone)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <p className="font-semibold tabular-nums">{milestone.amount ?? "?"} {escrow.asset.code}</p>
              {milestoneAction?.(milestone)}
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-line px-6 py-4 text-sm">
        <a href={escrow.explorerUrl} target="_blank" rel="noopener noreferrer" className={button.link}>Ver el contrato y sus movimientos en Stellar</a>
      </p>
    </div>
  );
}

/** Resultado de una operación enviada a la red, con su enlace verificable. */
export function TransactionResult({ label, result }: { label: string; result: Submitted }) {
  return (
    <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
      {label}: {result.status === "confirmed" ? "confirmada en Stellar" : "enviada, aún sin confirmar"}.{" "}
      <a href={result.explorerUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Ver transacción</a>
    </p>
  );
}
