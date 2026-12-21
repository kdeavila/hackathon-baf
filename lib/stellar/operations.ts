import { signWithWallet } from "./wallet";
import type { EscrowErrorBody } from "../trustless/errors";

/** Llamadas del navegador a las rutas de Stellar de la aplicación. */

export class OperationError extends Error {
  readonly code: string;
  readonly detail?: string;
  readonly txHash?: string;

  constructor(code: string, message: string, extra: { detail?: string; txHash?: string } = {}) {
    super(message);
    this.name = "OperationError";
    this.code = code;
    this.detail = extra.detail;
    this.txHash = extra.txHash;
  }
}

export type Submitted = {
  status: "confirmed" | "pending";
  txHash: string;
  explorerUrl: string;
  ledger?: number;
  contractId?: string;
};

export async function stellarApi<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new OperationError("NETWORK_ERROR", "No fue posible comunicarse con la aplicación. Revisa tu conexión.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as EscrowErrorBody | null)?.error;
    throw new OperationError(error?.code ?? "UPSTREAM_ERROR", error?.message ?? "La operación no pudo completarse.", {
      detail: error?.upstreamMessage,
      txHash: error?.txHash,
    });
  }
  return data as T;
}

/**
 * Ejecuta una operación completa: el servidor prepara la transacción, Varial
 * la firma y el servidor la envía. Solo hay un movimiento real si el resultado
 * es "confirmed".
 */
export async function signAndSubmit(area: "escrow" | "seals", action: string, body: unknown): Promise<Submitted> {
  const prepared = await stellarApi<{ unsignedXdr: string; signer: string }>(`/api/${area}/${action}`, body);
  const signedXdr = await signWithWallet(prepared.unsignedXdr, prepared.signer);
  return stellarApi<Submitted>(`/api/${area}/submit`, { signedXdr });
}

/** Texto para mostrar cualquier fallo de una operación. */
export function describeError(error: unknown): string {
  if (error instanceof OperationError) return error.detail ? `${error.message} (${error.detail})` : error.message;
  if (error instanceof Error && error.name === "WalletError") return error.message;
  return "Ocurrió un error inesperado. Inténtalo de nuevo.";
}
