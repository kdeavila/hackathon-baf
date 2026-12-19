import { EscrowError, errorFromTrustlessResponse } from "./errors";
import type {
  ApproveMilestonePayload,
  ChangeMilestoneStatusPayload,
  DeployMultiReleasePayload,
  EscrowBalance,
  FundEscrowPayload,
  IndexedEscrow,
  ReleaseMilestoneFundsPayload,
  SendTransactionResponse,
  UnsignedTransactionResponse,
} from "./types";

/** API V1 de Trustless Work sobre Stellar testnet. */
export const TRUSTLESS_TESTNET_URL = "https://dev.api.trustlesswork.com";

const DEFAULT_TIMEOUT_MS = 45_000;

export type TrustlessClientOptions = {
  /** Clave del servidor. Nunca debe llegar al navegador ni a los registros. */
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  /** Permite sustituir fetch en pruebas. */
  fetchImpl?: typeof fetch;
};

export type TrustlessClient = ReturnType<typeof createTrustlessClient>;

type Query = Record<string, string | string[] | boolean | undefined>;

function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const url = new URL(path, baseUrl);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((item) => url.searchParams.append(`${key}[]`, item));
    else url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 300) };
  }
}

export function createTrustlessClient(options: TrustlessClientOptions) {
  const baseUrl = options.baseUrl ?? TRUSTLESS_TESTNET_URL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request(method: "GET" | "POST", path: string, input: { body?: unknown; query?: Query } = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchImpl(buildUrl(baseUrl, path, input.query), {
        method,
        headers: { "Content-Type": "application/json", "x-api-key": options.apiKey },
        body: input.body === undefined ? undefined : JSON.stringify(input.body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "sin detalle";
      throw new EscrowError("NETWORK_ERROR", "No fue posible comunicarse con Trustless Work.", { upstreamMessage: reason });
    }

    const body = await readJson(response);
    const failedStatus = typeof body === "object" && body !== null && (body as { status?: unknown }).status === "FAILED";
    if (!response.ok || failedStatus) {
      throw errorFromTrustlessResponse(response.ok ? 500 : response.status, body);
    }
    return body;
  }

  /** Los endpoints de escritura no ejecutan nada: devuelven la transacción por firmar. */
  async function prepare(path: string, payload: unknown): Promise<UnsignedTransactionResponse> {
    const body = (await request("POST", path, { body: payload })) as Partial<UnsignedTransactionResponse> | null;
    if (!body || typeof body.unsignedTransaction !== "string" || !body.unsignedTransaction) {
      throw new EscrowError("UPSTREAM_ERROR", "Trustless Work no devolvió una transacción para firmar.");
    }
    return { status: body.status ?? "SUCCESS", unsignedTransaction: body.unsignedTransaction };
  }

  return {
    deployMultiRelease: (payload: DeployMultiReleasePayload) => prepare("/deployer/multi-release", payload),
    fundEscrow: (payload: FundEscrowPayload) => prepare("/escrow/multi-release/fund-escrow", payload),
    approveMilestone: (payload: ApproveMilestonePayload) => prepare("/escrow/multi-release/approve-milestone", payload),
    changeMilestoneStatus: (payload: ChangeMilestoneStatusPayload) =>
      prepare("/escrow/multi-release/change-milestone-status", payload),
    releaseMilestoneFunds: (payload: ReleaseMilestoneFundsPayload) =>
      prepare("/escrow/multi-release/release-milestone-funds", payload),

    /** Envía a Stellar una transacción ya firmada por la wallet del rol correspondiente. */
    async sendTransaction(signedXdr: string): Promise<SendTransactionResponse> {
      const body = await request("POST", "/helper/send-transaction", { body: { signedXdr } });
      return (body ?? { status: "UNKNOWN" }) as SendTransactionResponse;
    },

    /** Lee escrows del indexador; con validateOnChain los contrasta contra la red. */
    async getEscrows(contractIds: string[], validateOnChain = true): Promise<IndexedEscrow[]> {
      const body = await request("GET", "/helper/get-escrow-by-contract-ids", { query: { contractIds, validateOnChain } });
      return Array.isArray(body) ? (body as IndexedEscrow[]) : [];
    },

    async getBalances(addresses: string[]): Promise<EscrowBalance[]> {
      const body = await request("GET", "/helper/get-multiple-escrow-balance", { query: { addresses } });
      return Array.isArray(body) ? (body as EscrowBalance[]) : [];
    },
  };
}
