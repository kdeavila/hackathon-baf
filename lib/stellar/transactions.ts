import { FeeBumpTransaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { EscrowError } from "../trustless/errors";
import { STELLAR_NETWORK } from "./network";

export type TransactionSummary = {
  /** Identificador de la transacción en Stellar (hexadecimal). */
  hash: string;
  /** Cuenta que origina la transacción y debe firmarla. */
  source: string;
  operations: string[];
  signatures: number;
};

/** Resultado de buscar una transacción en la red; "not_found" significa que (aún) no aparece. */
export type TransactionLookup =
  | { status: "confirmed"; ledger: number; createdAt: string }
  | { status: "failed"; ledger: number; createdAt: string }
  | { status: "not_found" };

/** Decodifica una transacción de testnet. El hash solo depende del contenido, no de las firmas. */
export function readTransaction(xdr: unknown, field = "signedXdr"): TransactionSummary {
  if (typeof xdr !== "string" || !xdr.trim()) {
    throw new EscrowError("INVALID_REQUEST", `Falta la transacción en "${field}".`, { field });
  }
  try {
    const parsed = TransactionBuilder.fromXDR(xdr.trim(), STELLAR_NETWORK.passphrase);
    const inner = parsed instanceof FeeBumpTransaction ? parsed.innerTransaction : parsed;
    return {
      hash: Buffer.from(parsed.hash()).toString("hex"),
      source: inner.source,
      operations: inner.operations.map((operation) => operation.type),
      signatures: parsed.signatures.length,
    };
  } catch {
    throw new EscrowError("INVALID_REQUEST", `"${field}" no es una transacción Stellar válida.`, { field });
  }
}

/**
 * Exige una transacción firmada con las operaciones esperadas. Evita que las
 * rutas del servidor reenvíen a la red transacciones ajenas a la integración.
 */
export function readSignedTransaction(xdr: unknown, allowedOperations: readonly string[], field = "signedXdr"): TransactionSummary {
  const summary = readTransaction(xdr, field);
  if (summary.signatures === 0) {
    throw new EscrowError("INVALID_REQUEST", "La transacción no está firmada por la wallet.", { field });
  }
  const allowed = summary.operations.length > 0 && summary.operations.every((type) => allowedOperations.includes(type));
  if (!allowed) {
    throw new EscrowError("INVALID_REQUEST", "La transacción no corresponde a una operación admitida.", { field });
  }
  return summary;
}

/** Consulta en Horizon si la transacción quedó incluida en un ledger y si tuvo éxito. */
export async function findTransaction(hash: string, fetchImpl: typeof fetch = fetch): Promise<TransactionLookup> {
  let response: Response;
  try {
    response = await fetchImpl(`${STELLAR_NETWORK.horizonUrl}/transactions/${hash}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "sin detalle";
    throw new EscrowError("NETWORK_ERROR", "No fue posible consultar Stellar.", { upstreamMessage: reason, txHash: hash });
  }
  if (response.status === 404) return { status: "not_found" };
  if (!response.ok) {
    throw new EscrowError("UPSTREAM_ERROR", "Stellar no respondió la consulta de la transacción.", { txHash: hash });
  }
  const record = (await response.json()) as { successful?: boolean; ledger?: number; created_at?: string };
  return {
    status: record.successful ? "confirmed" : "failed",
    ledger: record.ledger ?? 0,
    createdAt: record.created_at ?? "",
  };
}

/** Espera unos segundos a que la transacción aparezca; si no aparece devuelve "not_found". */
export async function waitForTransaction(
  hash: string,
  options: { attempts?: number; delayMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<TransactionLookup> {
  const attempts = options.attempts ?? 8;
  const delayMs = options.delayMs ?? 1_500;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await findTransaction(hash, options.fetchImpl);
    if (result.status !== "not_found") return result;
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return { status: "not_found" };
}
