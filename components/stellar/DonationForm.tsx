"use client";

import { useState } from "react";
import { describeError, signAndSubmit } from "@/lib/stellar/operations";
import { connectWallet } from "@/lib/stellar/wallet";
import { TransactionResult } from "@/components/stellar/EscrowView";
import { button, Field, input } from "@/components/ui";
import type { Submitted } from "@/lib/stellar/operations";

/** Donación a un recaudo: el donante firma con Varial; no necesita cuenta en Renova. */
export default function DonationForm({ contractId, assetCode, onDonated }: { contractId: string; assetCode: string; onDonated: () => void }) {
  const [amount, setAmount] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Submitted | null>(null);

  async function donate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = amount.trim().replace(",", ".");
    if (!/^\d{1,8}(\.\d{1,7})?$/.test(value) || Number(value) <= 0) {
      setError(`Escribe un monto mayor que cero, con máximo siete decimales (por ejemplo 2.5).`);
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const donorAddress = await connectWallet();
      setResult(await signAndSubmit("escrow", "fund", { contractId, donorAddress, amount: value }));
      onDonated();
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={donate} className="space-y-4 p-6">
      <Field label={`Monto en ${assetCode} de prueba`} hint="Tu wallet debe tener ese saldo. Además pagarás una comisión de red mínima en XLM.">
        <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className={`${input} sm:max-w-xs`} />
      </Field>
      <button disabled={busy} className={button.primary}>{busy ? "Firma en Varial y espera la confirmación…" : "Donar con Varial"}</button>
      {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">{error}</p>}
      {result && <TransactionResult label="Donación" result={result} />}
    </form>
  );
}
