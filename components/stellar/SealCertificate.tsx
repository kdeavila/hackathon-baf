"use client";

import { useCallback, useEffect, useState } from "react";
import { describeError, stellarApi } from "@/lib/stellar/operations";
import { accountUrl, SEAL_EMISSION_ID, shortAddress } from "@/lib/stellar/public";
import { button } from "@/components/ui";
import type { SealVerification } from "@/lib/stellar/seal";

type Organization = { id: string; name: string; status: string; wallet_address: string | null };
type Check = { state: "loading" } | { state: "error"; message: string } | { state: "done"; result: SealVerification; checkedAt: Date };

const formatDateTime = (value: string | Date) =>
  new Date(value).toLocaleString("es-CO", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Emblema del sello: una roseta con el resultado de la verificación en el centro. */
function Emblem({ tone }: { tone: "valid" | "pending" | "invalid" }) {
  const colors = { valid: ["#153d2d", "#b8e7b3"], pending: ["#8a6d1a", "#fdecc0"], invalid: ["#8f2d2d", "#f8d4d4"] }[tone];
  const points = Array.from({ length: 24 }, (_, index) => {
    const radius = index % 2 === 0 ? 46 : 39;
    const angle = (index * Math.PI) / 12;
    return `${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 drop-shadow-sm sm:h-28 sm:w-28" aria-hidden="true">
      <polygon points={points} fill={colors[0]} />
      <circle cx="50" cy="50" r="31" fill="none" stroke={colors[1]} strokeWidth="1.5" strokeDasharray="2 3" />
      <circle cx="50" cy="50" r="25" fill={colors[1]} />
      {tone === "valid" && <path d="M38 51l8 8 16-18" fill="none" stroke={colors[0]} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
      {tone === "pending" && <path d="M50 37v15l9 6" fill="none" stroke={colors[0]} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
      {tone === "invalid" && <path d="M40 40l20 20M60 40L40 60" fill="none" stroke={colors[0]} strokeWidth="6" strokeLinecap="round" />}
    </svg>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold">{children}</dd>
    </div>
  );
}

const external = "underline underline-offset-4 hover:text-emerald-800";

/**
 * Certificado del Sello Renova de una organización. El estado no se toma de
 * la base de datos: se comprueba en Stellar cada vez que se muestra.
 */
export default function SealCertificate({ organization }: { organization: Organization }) {
  const [check, setCheck] = useState<Check>({ state: "loading" });
  const wallet = organization.wallet_address;

  const verify = useCallback(async () => {
    if (!wallet) return;
    setCheck({ state: "loading" });
    try {
      const query = new URLSearchParams({ organizationId: organization.id, organizationAddress: wallet, emissionId: SEAL_EMISSION_ID, issuance: "1" });
      setCheck({ state: "done", result: await stellarApi<SealVerification>(`/api/seals/verify?${query}`), checkedAt: new Date() });
    } catch (error) {
      setCheck({ state: "error", message: describeError(error) });
    }
  }, [organization.id, wallet]);

  useEffect(() => { void Promise.resolve().then(verify); }, [verify]);

  const status = check.state === "done" ? check.result.status : null;
  const tone = status === "valid" ? "valid" : status === "mismatch" || organization.status === "revoked" ? "invalid" : "pending";
  const frame = { valid: "border-emerald-700 from-emerald-50", pending: "border-amber-400 from-amber-50", invalid: "border-red-300 from-red-50" }[tone];

  let headline = "Comprobando en Stellar…";
  let explanation = "Estamos consultando la cuenta de la fundación en la red.";
  if (!wallet) {
    headline = "Sin wallet registrada";
    explanation = "Esta organización se registró sin una wallet de Stellar, así que la fundación no puede emitirle un sello verificable. Regístrala de nuevo conectando Varial.";
  } else if (check.state === "error") {
    headline = "No pudimos verificar el sello";
    explanation = check.message;
  } else if (status === "valid") {
    headline = "Sello vigente";
    explanation = "La cuenta de la fundación en Stellar registra una habilitación que coincide con esta organización y su wallet. Cualquier persona puede comprobarlo.";
  } else if (status === "mismatch") {
    headline = "El sello no coincide";
    explanation = "En Stellar hay un sello para esta organización, pero fue emitido para otra wallet. Consulta con la fundación.";
  } else if (status === "absent") {
    headline = organization.status === "revoked" ? "Sello revocado" : "Sello aún no emitido";
    explanation = organization.status === "revoked"
      ? "La fundación retiró la habilitación y el registro ya no está en Stellar."
      : organization.status === "active"
        ? "La fundación habilitó la organización, pero todavía no ha firmado el sello en Stellar. Sin él no es posible activar recaudos."
        : "La fundación está revisando la organización. Cuando la habilite firmará el sello en Stellar y aparecerá aquí.";
  }

  return (
    <article className={`rounded-2xl border-2 bg-gradient-to-br to-white p-6 sm:p-8 ${frame}`}>
      <div className="flex flex-wrap items-center gap-6">
        <Emblem tone={tone} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800">Sello Renova</p>
          <h3 className="mt-1 text-2xl font-bold tracking-tight">{organization.name}</h3>
          <p role="status" className="mt-2 text-lg font-semibold">{headline}</p>
          <p className="mt-1 max-w-xl text-sm text-muted">{explanation}</p>
        </div>
      </div>

      {check.state === "done" && wallet && (
        <dl className="mt-6 grid gap-5 border-t border-line-strong pt-6 sm:grid-cols-2">
          <Detail label={status === "valid" ? "Emitido por" : "Cuenta emisora consultada"}>
            Fundación Reciclando Sonrisas ·{" "}
            <a href={check.result.issuerUrl} target="_blank" rel="noopener noreferrer" className={external}>{shortAddress(check.result.issuer)}</a>
          </Detail>
          <Detail label="Wallet de la organización">
            <a href={accountUrl(wallet)} target="_blank" rel="noopener noreferrer" className={external}>{shortAddress(wallet)}</a>
          </Detail>
          <Detail label="Red">Stellar testnet</Detail>
          <Detail label="Registro en la cuenta emisora"><span className="font-mono text-xs">{check.result.dataName}</span></Detail>
          {check.result.issuance && (
            <Detail label="Firmado en Stellar">
              {formatDateTime(check.result.issuance.issuedAt)} ·{" "}
              <a href={check.result.issuance.explorerUrl} target="_blank" rel="noopener noreferrer" className={external}>ver transacción</a>
            </Detail>
          )}
          <Detail label="Última verificación">{formatDateTime(check.checkedAt)}</Detail>
        </dl>
      )}

      {wallet && (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button onClick={() => void verify()} disabled={check.state === "loading"} className={button.secondary}>
            {check.state === "loading" ? "Verificando…" : "Verificar de nuevo en Stellar"}
          </button>
          <p className="text-xs text-muted">En la red solo queda un código de verificación; no se publican datos de la organización.</p>
        </div>
      )}
    </article>
  );
}
