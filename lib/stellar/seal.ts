import { createHash } from "node:crypto";
import { Account, BASE_FEE, FeeBumpTransaction, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { EscrowError } from "../trustless/errors";
import { accountUrl, isAccountAddress, STELLAR_NETWORK, transactionUrl } from "./network";
import { waitForTransaction } from "./transactions";

/**
 * Sello Renova en Stellar. La cuenta de la fundación guarda una entrada de
 * datos por organización: `RENOVA:<id>` -> SHA-256 de la declaración de
 * habilitación. En la red solo queda el identificador y el hash; ningún dato
 * personal. Revocar elimina la entrada. El sello administrativo de la
 * aplicación sigue siendo necesario: este registro lo hace verificable.
 */

const DATA_PREFIX = "RENOVA:";
const MAX_DATA_NAME_BYTES = 64;
const SIGNING_WINDOW_SECONDS = 300;

export type SealDeps = {
  /** Wallet pública de la fundación: única cuenta que puede emitir o revocar. */
  foundationAddress: string;
  fetchImpl?: typeof fetch;
  waitAttempts?: number;
  waitDelayMs?: number;
};

export type SealInput = {
  /** Identificador interno de la organización. Queda público en la red. */
  organizationId: string;
  /** Wallet de la organización habilitada. */
  organizationAddress: string;
  /** Identificador de esta emisión; cambia en cada nueva habilitación. */
  emissionId: string;
};

export type PreparedSeal = {
  operation: "issue" | "revoke";
  network: "testnet";
  /** Siempre la wallet de la fundación. */
  signer: string;
  unsignedXdr: string;
  txHash: string;
  dataName: string;
};

export type SubmittedSeal = {
  status: "confirmed" | "pending";
  operation: "issue" | "revoke";
  txHash: string;
  explorerUrl: string;
  ledger?: number;
};

export type SealVerification = {
  /** "valid": vigente. "absent": nunca emitido o revocado. "mismatch": existe, pero para otros datos. */
  status: "valid" | "absent" | "mismatch";
  network: "testnet";
  issuer: string;
  dataName: string;
  issuerUrl: string;
  /** Transacción que registró el sello vigente. Solo si se pidió y pudo encontrarse. */
  issuance?: { txHash: string; issuedAt: string; explorerUrl: string };
};

/** Entradas `RENOVA:*` de la cuenta de la fundación: nombre -> hash registrado. */
export type SealEntries = Map<string, Buffer>;

export function loadSealDeps(env: Record<string, string | undefined> = process.env): SealDeps {
  const foundationAddress = env.RENOVA_FOUNDATION_PUBLIC_KEY?.trim();
  if (!isAccountAddress(foundationAddress)) {
    throw new EscrowError("CONFIG_MISSING", "Falta RENOVA_FOUNDATION_PUBLIC_KEY o no es una dirección Stellar válida.");
  }
  return { foundationAddress };
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,48}$/.test(value)) {
    throw new EscrowError("INVALID_REQUEST", `"${field}" es obligatorio y solo admite letras, números, guion y guion bajo (máx. 48).`, { field });
  }
  return value;
}

function requireSeal(input: SealInput): SealInput {
  const organizationId = requireId(input?.organizationId, "organizationId");
  const emissionId = requireId(input?.emissionId, "emissionId");
  if (!isAccountAddress(input?.organizationAddress)) {
    throw new EscrowError("INVALID_REQUEST", `"organizationAddress" debe ser una dirección Stellar pública (empieza por G).`, {
      field: "organizationAddress",
    });
  }
  return { organizationId, emissionId, organizationAddress: input.organizationAddress };
}

/** Nombre de la entrada de datos en la cuenta de la fundación. */
export function sealDataName(organizationId: string): string {
  const name = `${DATA_PREFIX}${organizationId}`;
  if (Buffer.byteLength(name) > MAX_DATA_NAME_BYTES) {
    throw new EscrowError("INVALID_REQUEST", "El identificador de la organización es demasiado largo para registrarse en Stellar.", {
      field: "organizationId",
    });
  }
  return name;
}

/** Hash de la declaración `renova:v1|<organización>|<wallet>|<emisión>`. */
export function sealHash(input: SealInput): Buffer {
  const declaration = ["renova:v1", input.organizationId, input.organizationAddress, input.emissionId].join("|");
  return createHash("sha256").update(declaration).digest();
}

async function horizon(path: string, deps: SealDeps, init?: RequestInit): Promise<Response> {
  try {
    return await (deps.fetchImpl ?? fetch)(`${STELLAR_NETWORK.horizonUrl}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "sin detalle";
    throw new EscrowError("NETWORK_ERROR", "No fue posible consultar Stellar.", { upstreamMessage: reason });
  }
}

async function prepare(operation: "issue" | "revoke", dataName: string, value: Buffer | null, deps: SealDeps): Promise<PreparedSeal> {
  const response = await horizon(`/accounts/${deps.foundationAddress}`, deps);
  if (response.status === 404) {
    throw new EscrowError("ESCROW_REJECTED", "La cuenta de la fundación no existe en testnet. Debe recibir XLM de prueba primero.");
  }
  if (!response.ok) throw new EscrowError("UPSTREAM_ERROR", "Stellar no respondió la consulta de la cuenta de la fundación.");
  const { sequence } = (await response.json()) as { sequence: string };

  const transaction = new TransactionBuilder(new Account(deps.foundationAddress, sequence), {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_NETWORK.passphrase,
  })
    .addOperation(Operation.manageData({ name: dataName, value }))
    .setTimeout(SIGNING_WINDOW_SECONDS)
    .build();

  return {
    operation,
    network: STELLAR_NETWORK.name,
    signer: deps.foundationAddress,
    unsignedXdr: transaction.toXDR(),
    txHash: Buffer.from(transaction.hash()).toString("hex"),
    dataName,
  };
}

/** Prepara la emisión del sello. Debe firmarla la wallet de la fundación en los próximos cinco minutos. */
export async function prepareSealIssue(input: SealInput, deps: SealDeps): Promise<PreparedSeal> {
  const seal = requireSeal(input);
  return prepare("issue", sealDataName(seal.organizationId), sealHash(seal), deps);
}

/** Prepara la revocación: elimina la entrada de la organización. */
export async function prepareSealRevoke(input: Pick<SealInput, "organizationId">, deps: SealDeps): Promise<PreparedSeal> {
  return prepare("revoke", sealDataName(requireId(input?.organizationId, "organizationId")), null, deps);
}

/** Acepta únicamente una transacción de la fundación con una sola operación de sello. */
function readSealTransaction(signedXdr: unknown, deps: SealDeps): { hash: string; operation: "issue" | "revoke" } {
  const reject = (message: string) => new EscrowError("INVALID_REQUEST", message, { field: "signedXdr" });
  if (typeof signedXdr !== "string" || !signedXdr.trim()) throw reject(`Falta la transacción en "signedXdr".`);

  let parsed;
  try {
    parsed = TransactionBuilder.fromXDR(signedXdr.trim(), STELLAR_NETWORK.passphrase);
  } catch {
    throw reject(`"signedXdr" no es una transacción Stellar válida.`);
  }
  if (parsed instanceof FeeBumpTransaction || parsed.operations.length !== 1) throw reject("La transacción no corresponde a un sello Renova.");

  const [operation] = parsed.operations;
  const fromFoundation = parsed.source === deps.foundationAddress && (operation.source ?? parsed.source) === deps.foundationAddress;
  if (operation.type !== "manageData" || !operation.name.startsWith(DATA_PREFIX) || !fromFoundation) {
    throw reject("La transacción no corresponde a un sello Renova de la fundación.");
  }
  if (parsed.signatures.length === 0) throw reject("La transacción no está firmada por la wallet.");

  return { hash: Buffer.from(parsed.hash()).toString("hex"), operation: operation.value ? "issue" : "revoke" };
}

function rejectionFromHorizon(body: unknown, txHash: string): EscrowError {
  const codes = (body as { extras?: { result_codes?: { transaction?: string; operations?: string[] } } })?.extras?.result_codes;
  const upstreamMessage = codes ? JSON.stringify(codes) : undefined;
  if (codes?.transaction === "tx_bad_auth") {
    return new EscrowError("ESCROW_REJECTED", "La firma no corresponde a la wallet de la fundación.", { upstreamMessage, txHash });
  }
  if (codes?.transaction === "tx_bad_seq" || codes?.transaction === "tx_too_late") {
    return new EscrowError("ESCROW_REJECTED", "La transacción venció o quedó desactualizada. Prepárala de nuevo.", { upstreamMessage, txHash });
  }
  return new EscrowError("TRANSACTION_FAILED", "Stellar rechazó la transacción del sello.", { upstreamMessage, txHash });
}

/** Envía la emisión o revocación firmada y comprueba el resultado en la red. */
export async function submitSealTransaction(input: { signedXdr: string }, deps: SealDeps): Promise<SubmittedSeal> {
  const { hash, operation } = readSealTransaction(input?.signedXdr, deps);
  const response = await horizon("/transactions", deps, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ tx: input.signedXdr.trim() }).toString(),
  });
  if (response.status === 400) throw rejectionFromHorizon(await response.json().catch(() => null), hash);
  if (!response.ok && response.status !== 504) {
    throw new EscrowError("UPSTREAM_ERROR", "Stellar no aceptó la transacción del sello.", { txHash: hash });
  }

  const lookup = await waitForTransaction(hash, { attempts: deps.waitAttempts, delayMs: deps.waitDelayMs, fetchImpl: deps.fetchImpl });
  if (lookup.status === "failed") {
    throw new EscrowError("TRANSACTION_FAILED", "Stellar procesó la transacción del sello, pero falló y no tuvo efecto.", { txHash: hash });
  }
  return {
    status: lookup.status === "confirmed" ? "confirmed" : "pending",
    operation,
    txHash: hash,
    explorerUrl: transactionUrl(hash),
    ...(lookup.status === "confirmed" ? { ledger: lookup.ledger } : {}),
  };
}

/**
 * Lee de Stellar todos los sellos vigentes. Se consulta la cuenta completa: la
 * ruta `/data/{clave}` de Horizon no decodifica los dos puntos codificados
 * (`%3A`) y nunca encontraría una clave `RENOVA:...`.
 */
export async function readSealEntries(deps: SealDeps): Promise<SealEntries> {
  const entries: SealEntries = new Map();
  const response = await horizon(`/accounts/${deps.foundationAddress}`, deps);
  if (response.status === 404) return entries;
  if (!response.ok) throw new EscrowError("UPSTREAM_ERROR", "Stellar no respondió la consulta de los sellos.");

  const { data } = (await response.json()) as { data?: Record<string, string> };
  for (const [name, value] of Object.entries(data ?? {})) {
    if (name.startsWith(DATA_PREFIX) && typeof value === "string") entries.set(name, Buffer.from(value, "base64"));
  }
  return entries;
}

/**
 * Busca qué organización tiene un sello vigente para esa wallet. Sirve cuando
 * solo se conoce la wallet, por ejemplo al leer un escrow desde la red.
 */
export function findSealedOrganization(organizationAddress: string, entries: SealEntries, emissionId: string): string | null {
  for (const [name, registered] of entries) {
    const organizationId = name.slice(DATA_PREFIX.length);
    if (registered.equals(sealHash({ organizationId, organizationAddress, emissionId }))) return organizationId;
  }
  return null;
}

/** Busca la transacción que registró el sello vigente. Es informativo: si falla devuelve null. */
async function findSealIssuance(dataName: string, deps: SealDeps): Promise<SealVerification["issuance"] | null> {
  try {
    const response = await horizon(`/accounts/${deps.foundationAddress}/operations?order=desc&limit=200`, deps);
    if (!response.ok) return null;
    const body = (await response.json()) as {
      _embedded?: { records?: Array<{ type?: string; name?: string; value?: string; transaction_hash?: string; created_at?: string }> };
    };
    const latest = body._embedded?.records?.find((record) => record.type === "manage_data" && record.name === dataName);
    if (!latest?.value || !latest.transaction_hash) return null;
    return { txHash: latest.transaction_hash, issuedAt: latest.created_at ?? "", explorerUrl: transactionUrl(latest.transaction_hash) };
  } catch {
    return null;
  }
}

/** Comprueba en Stellar, no en la base de datos, si el sello está vigente para esos datos. */
export async function verifySeal(input: SealInput, deps: SealDeps, options: { withIssuance?: boolean } = {}): Promise<SealVerification> {
  const seal = requireSeal(input);
  const dataName = sealDataName(seal.organizationId);
  const result = { network: STELLAR_NETWORK.name, issuer: deps.foundationAddress, dataName, issuerUrl: accountUrl(deps.foundationAddress) };

  const registered = (await readSealEntries(deps)).get(dataName);
  if (!registered) return { status: "absent", ...result };
  if (!registered.equals(sealHash(seal))) return { status: "mismatch", ...result };

  const issuance = options.withIssuance ? await findSealIssuance(dataName, deps) : null;
  return { status: "valid", ...result, ...(issuance ? { issuance } : {}) };
}
