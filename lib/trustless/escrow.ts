import { contractUrl, isAccountAddress, isContractAddress, STELLAR_NETWORK, TEST_ASSET, transactionUrl } from "../stellar/network";
import { SEAL_EMISSION_ID } from "../stellar/public";
import { findSealedOrganization, readSealEntries, verifySeal } from "../stellar/seal";
import { readSignedTransaction, readTransaction, waitForTransaction } from "../stellar/transactions";
import { fromApiNumber, parseAssetAmount, sumAmounts, toApiNumber } from "./amounts";
import { createTrustlessClient } from "./client";
import { EscrowError } from "./errors";
import type { TrustlessClient } from "./client";
import type { AssetRef } from "../stellar/network";
import type { SealEntries } from "../stellar/seal";
import type { IndexedEscrow } from "./types";

/**
 * Adaptador de escrow para la aplicación. Cada operación de escritura solo
 * PREPARA una transacción: nada cambia en Stellar hasta que la wallet indicada
 * en `signer` la firma y se envía con `submitSignedTransaction`.
 */

export type EscrowDeps = {
  client: TrustlessClient;
  /** Wallet pública de la fundación: aprueba hitos y libera fondos. */
  foundationAddress: string;
  /** Solo para pruebas: sustituye fetch en las consultas a Horizon. */
  fetchImpl?: typeof fetch;
  waitAttempts?: number;
  waitDelayMs?: number;
};

export type EscrowOperation = "create" | "fund" | "evidence" | "approve" | "release";

export type PreparedTransaction = {
  operation: EscrowOperation;
  network: "testnet";
  /** Cuenta que debe firmar `unsignedXdr` en su wallet. */
  signer: string;
  unsignedXdr: string;
  /** Hash que tendrá la transacción si se firma tal como se entrega. */
  txHash: string;
  /** Ausente al crear: el escrow aún no existe. */
  contractId?: string;
};

export type SubmittedTransaction = {
  /** "confirmed": incluida con éxito en un ledger. "pending": enviada, aún sin confirmar. */
  status: "confirmed" | "pending";
  txHash: string;
  explorerUrl: string;
  ledger?: number;
  /** Solo al crear: dirección del nuevo escrow. Guardarla en `campaigns.escrow_contract_id`. */
  contractId?: string;
};

export type CreateEscrowInput = {
  /** Identificador de la campaña. Queda público en la red: sin datos personales. */
  campaignId: string;
  /** Título y descripción quedan públicos en la red: sin datos personales. */
  title: string;
  description: string;
  /** Wallet de la organización: reporta avances y, por defecto, recibe los fondos. */
  organizationAddress: string;
  /** Wallet que firma y paga la creación del escrow. */
  signer: string;
  milestones: Array<{
    description: string;
    /** Texto decimal en unidades del activo, por ejemplo "2.5". */
    amount: string;
    /** Opcional: cuenta que recibe este hito si no es la organización. */
    receiver?: string;
  }>;
};

export type FundEscrowInput = { contractId: string; donorAddress: string; amount: string };

/** Activación del recaudo de una campaña por su organización. */
export type CampaignEscrowInput = {
  /** Identificador de la campaña. Queda público en la red. */
  campaignId: string;
  title: string;
  description: string;
  /** Identificador de la organización, con el que se emitió su sello. */
  organizationId: string;
  /** Wallet de la organización: firma la creación y recibe los fondos de cada hito. */
  organizationAddress: string;
  milestones: Array<{ description: string; amount: string }>;
};
export type MilestoneInput = { contractId: string; milestoneIndex: number };
export type EvidenceInput = MilestoneInput & {
  organizationAddress: string;
  /** Referencia no sensible a la evidencia. Queda pública en la red. */
  evidenceRef: string;
  status?: string;
};

export type EscrowMilestoneState = {
  /** Posición desde cero, igual que en el contrato. */
  index: number;
  description: string;
  amount: string | null;
  status: string;
  evidence: string;
  receiver: string | null;
  approved: boolean;
  released: boolean;
  disputed: boolean;
};

/** Comprobaciones hechas contra la red para decidir si el escrow es de Renova. */
export type EscrowVerification = {
  /** La wallet de la fundación es quien aprueba y quien libera. */
  foundationControls: boolean;
  /** La organización tiene un sello vigente en Stellar; null si no pudo consultarse. */
  organizationSeal: boolean | null;
};

export type EscrowState = {
  contractId: string;
  network: "testnet";
  asset: AssetRef;
  title: string;
  description: string;
  campaignId: string;
  /** Suma de los hitos. */
  target: string;
  /** Saldo actual del contrato; null si no pudo consultarse. */
  balance: string | null;
  /** Suma de los hitos ya liberados. */
  released: string;
  roles: { approver: string | null; releaseSigner: string | null; serviceProvider: string | null };
  milestones: EscrowMilestoneState[];
  verification: EscrowVerification;
  explorerUrl: string;
};

const MAX_MILESTONES = 50;

/** Lee la configuración del servidor. Las claves nunca se exponen al navegador. */
export function loadEscrowDeps(env: Record<string, string | undefined> = process.env): EscrowDeps {
  const apiKey = env.TRUSTLESS_WORK_API_KEY?.trim();
  if (!apiKey) {
    throw new EscrowError("CONFIG_MISSING", "Falta TRUSTLESS_WORK_API_KEY en la configuración del servidor.");
  }
  const foundationAddress = env.RENOVA_FOUNDATION_PUBLIC_KEY?.trim();
  if (!isAccountAddress(foundationAddress)) {
    throw new EscrowError("CONFIG_MISSING", "Falta RENOVA_FOUNDATION_PUBLIC_KEY o no es una dirección Stellar válida.");
  }
  return { client: createTrustlessClient({ apiKey }), foundationAddress };
}

function invalid(field: string, message: string): EscrowError {
  return new EscrowError("INVALID_REQUEST", message, { field });
}

function requireAccount(value: unknown, field: string): string {
  if (!isAccountAddress(value)) throw invalid(field, `"${field}" debe ser una dirección Stellar pública (empieza por G).`);
  return value;
}

function requireContract(value: unknown, field: string): string {
  if (!isContractAddress(value)) throw invalid(field, `"${field}" debe ser la dirección de un escrow (empieza por C).`);
  return value;
}

function requireText(value: unknown, field: string, maxLength: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > maxLength) {
    throw invalid(field, `"${field}" es obligatorio y admite máximo ${maxLength} caracteres.`);
  }
  return text;
}

function requireMilestoneIndex(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= MAX_MILESTONES) {
    throw invalid("milestoneIndex", `"milestoneIndex" debe ser la posición del hito contada desde cero.`);
  }
  return value;
}

function requireCampaignId(value: unknown): string {
  const campaignId = requireText(value, "campaignId", 64);
  if (!/^[A-Za-z0-9_-]+$/.test(campaignId)) {
    throw invalid("campaignId", `"campaignId" solo admite letras, números, guion y guion bajo.`);
  }
  return campaignId;
}

function prepared(operation: EscrowOperation, signer: string, unsignedXdr: string, contractId?: string): PreparedTransaction {
  const { hash } = readTransaction(unsignedXdr, "unsignedXdr");
  return { operation, network: STELLAR_NETWORK.name, signer, unsignedXdr, txHash: hash, ...(contractId ? { contractId } : {}) };
}

/** Prepara el despliegue de un escrow Multi-Release con un hito por desembolso. */
export async function prepareCreateEscrow(input: CreateEscrowInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const signer = requireAccount(input?.signer, "signer");
  const organization = requireAccount(input?.organizationAddress, "organizationAddress");
  const campaignId = requireCampaignId(input?.campaignId);
  const title = requireText(input?.title, "title", 120);
  const description = requireText(input?.description, "description", 500);
  if (!Array.isArray(input?.milestones) || input.milestones.length === 0 || input.milestones.length > MAX_MILESTONES) {
    throw invalid("milestones", `Se requiere entre 1 y ${MAX_MILESTONES} hitos.`);
  }
  const milestones = input.milestones.map((milestone, index) => ({
    description: requireText(milestone?.description, `milestones.${index}.description`, 200),
    amount: toApiNumber(parseAssetAmount(milestone?.amount, `milestones.${index}.amount`)),
    receiver: milestone?.receiver === undefined ? organization : requireAccount(milestone.receiver, `milestones.${index}.receiver`),
  }));

  const { unsignedTransaction } = await deps.client.deployMultiRelease({
    signer,
    engagementId: campaignId,
    title,
    description,
    roles: {
      approver: deps.foundationAddress,
      releaseSigner: deps.foundationAddress,
      disputeResolver: deps.foundationAddress,
      platformAddress: deps.foundationAddress,
      serviceProvider: organization,
    },
    platformFee: 0,
    milestones,
    trustline: { symbol: TEST_ASSET.code, address: TEST_ASSET.issuer },
  });
  return prepared("create", signer, unsignedTransaction);
}

/**
 * Prepara el escrow de una campaña para que lo active su organización. Exige
 * que la organización tenga un Sello Renova vigente en Stellar y que la
 * campaña no tenga ya un recaudo. Los fondos de cada hito van a su wallet.
 */
export async function prepareCampaignEscrow(input: CampaignEscrowInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const organizationAddress = requireAccount(input?.organizationAddress, "organizationAddress");
  const seal = await verifySeal(
    { organizationId: input?.organizationId, organizationAddress, emissionId: SEAL_EMISSION_ID },
    sealDepsOf(deps),
  );
  if (seal.status !== "valid") {
    throw new EscrowError("ESCROW_REJECTED", "La organización no tiene un Sello Renova vigente en Stellar para esta wallet.");
  }
  if (await findCampaignEscrow({ campaignId: input?.campaignId, organizationAddress }, deps)) {
    throw new EscrowError("ESCROW_REJECTED", "Esta campaña ya tiene un recaudo activo.");
  }
  const milestones = (Array.isArray(input?.milestones) ? input.milestones : []).map((milestone) => ({
    description: milestone?.description,
    amount: milestone?.amount,
  }));
  return prepareCreateEscrow(
    { campaignId: input.campaignId, title: input.title, description: input.description, organizationAddress, signer: organizationAddress, milestones },
    deps,
  );
}

/** Prepara una donación. Cualquier cuenta con saldo del activo puede aportar. */
export async function prepareFundEscrow(input: FundEscrowInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const contractId = requireContract(input?.contractId, "contractId");
  const signer = requireAccount(input?.donorAddress, "donorAddress");
  const amount = toApiNumber(parseAssetAmount(input?.amount, "amount"));
  const { unsignedTransaction } = await deps.client.fundEscrow({ contractId, signer, amount });
  return prepared("fund", signer, unsignedTransaction, contractId);
}

/** Prepara el reporte de avance de un hito. Lo firma la organización. */
export async function prepareMilestoneEvidence(input: EvidenceInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const contractId = requireContract(input?.contractId, "contractId");
  const milestoneIndex = requireMilestoneIndex(input?.milestoneIndex);
  const signer = requireAccount(input?.organizationAddress, "organizationAddress");
  const { unsignedTransaction } = await deps.client.changeMilestoneStatus({
    contractId,
    milestoneIndex: String(milestoneIndex),
    serviceProvider: signer,
    newEvidence: requireText(input?.evidenceRef, "evidenceRef", 200),
    newStatus: input?.status === undefined ? "completed" : requireText(input.status, "status", 40),
  });
  return prepared("evidence", signer, unsignedTransaction, contractId);
}

/** Prepara la aprobación de un hito. Solo la wallet de la fundación puede firmarla. */
export async function prepareApproveMilestone(input: MilestoneInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const contractId = requireContract(input?.contractId, "contractId");
  const milestoneIndex = requireMilestoneIndex(input?.milestoneIndex);
  const { unsignedTransaction } = await deps.client.approveMilestone({
    contractId,
    milestoneIndex: String(milestoneIndex),
    approver: deps.foundationAddress,
  });
  return prepared("approve", deps.foundationAddress, unsignedTransaction, contractId);
}

/** Prepara la liberación de un hito aprobado. Solo la wallet de la fundación puede firmarla. */
export async function prepareReleaseMilestone(input: MilestoneInput, deps: EscrowDeps): Promise<PreparedTransaction> {
  const contractId = requireContract(input?.contractId, "contractId");
  const milestoneIndex = requireMilestoneIndex(input?.milestoneIndex);
  const { unsignedTransaction } = await deps.client.releaseMilestoneFunds({
    contractId,
    milestoneIndex: String(milestoneIndex),
    releaseSigner: deps.foundationAddress,
  });
  return prepared("release", deps.foundationAddress, unsignedTransaction, contractId);
}

/**
 * Envía una transacción firmada y comprueba el resultado en Stellar. Solo
 * devuelve "confirmed" cuando Horizon informa que la transacción tuvo éxito.
 */
export async function submitSignedTransaction(input: { signedXdr: string }, deps: EscrowDeps): Promise<SubmittedTransaction> {
  const summary = readSignedTransaction(input?.signedXdr, ["invokeHostFunction"]);
  const waitOptions = { attempts: deps.waitAttempts, delayMs: deps.waitDelayMs, fetchImpl: deps.fetchImpl };

  let contractId: string | undefined;
  let sendError: unknown;
  try {
    const response = await deps.client.sendTransaction(input.signedXdr.trim());
    if (isContractAddress(response.contractId)) contractId = response.contractId;
  } catch (error) {
    sendError = error;
  }

  // Trustless Work puede responder con error aunque la transacción haya llegado a la red.
  const lookup = sendError
    ? await waitForTransaction(summary.hash, { ...waitOptions, attempts: 2 }).catch(() => ({ status: "not_found" as const }))
    : await waitForTransaction(summary.hash, waitOptions);

  if (lookup.status === "failed") {
    throw new EscrowError("TRANSACTION_FAILED", "Stellar procesó la transacción, pero la operación falló y no tuvo efecto.", {
      txHash: summary.hash,
      upstreamMessage: sendError instanceof EscrowError ? sendError.upstreamMessage : undefined,
    });
  }
  if (lookup.status === "not_found" && sendError) throw sendError;

  return {
    status: lookup.status === "confirmed" ? "confirmed" : "pending",
    txHash: summary.hash,
    explorerUrl: transactionUrl(summary.hash),
    ...(lookup.status === "confirmed" ? { ledger: lookup.ledger } : {}),
    ...(contractId ? { contractId } : {}),
  };
}

function toState(escrow: IndexedEscrow, contractId: string, balance: string | null, verification: EscrowVerification): EscrowState {
  const milestones = (escrow.milestones ?? []).map((milestone, index) => ({
    index,
    description: milestone.description ?? "",
    amount: fromApiNumber(milestone.amount),
    status: milestone.status ?? "pending",
    evidence: milestone.evidence ?? "",
    receiver: milestone.receiver ?? null,
    approved: milestone.flags?.approved === true,
    released: milestone.flags?.released === true,
    disputed: milestone.flags?.disputed === true,
  }));
  const amountsOf = (items: EscrowMilestoneState[]) => items.flatMap((item) => (item.amount === null ? [] : [item.amount]));

  return {
    contractId,
    network: STELLAR_NETWORK.name,
    asset: { code: TEST_ASSET.code, issuer: TEST_ASSET.issuer },
    title: escrow.title ?? "",
    description: escrow.description ?? "",
    campaignId: escrow.engagementId ?? "",
    target: sumAmounts(amountsOf(milestones)),
    balance,
    released: sumAmounts(amountsOf(milestones.filter((milestone) => milestone.released))),
    roles: {
      approver: escrow.roles?.approver ?? null,
      releaseSigner: escrow.roles?.releaseSigner ?? null,
      serviceProvider: escrow.roles?.serviceProvider ?? null,
    },
    milestones,
    verification,
    explorerUrl: contractUrl(contractId),
  };
}

/** La fundación controla el escrow si es quien aprueba y quien libera. */
function foundationControls(escrow: IndexedEscrow, deps: EscrowDeps): boolean {
  return escrow.roles?.approver === deps.foundationAddress && escrow.roles?.releaseSigner === deps.foundationAddress;
}

function sealDepsOf(deps: EscrowDeps) {
  return { foundationAddress: deps.foundationAddress, fetchImpl: deps.fetchImpl };
}

function verify(escrow: IndexedEscrow, deps: EscrowDeps, seals: SealEntries | null): EscrowVerification {
  const organization = escrow.roles?.serviceProvider;
  return {
    foundationControls: foundationControls(escrow, deps),
    organizationSeal: seals === null || !organization ? null : findSealedOrganization(organization, seals, SEAL_EMISSION_ID) !== null,
  };
}

/** Consulta el escrow validado contra la red, su saldo y si pertenece a una organización con sello. */
export async function getEscrowState(contractIdInput: string, deps: EscrowDeps): Promise<EscrowState> {
  const contractId = requireContract(contractIdInput, "contractId");
  const [escrows, balances, seals] = await Promise.all([
    deps.client.getEscrows([contractId], true),
    deps.client.getBalances([contractId]).catch(() => []),
    readSealEntries(sealDepsOf(deps)).catch(() => null),
  ]);
  const escrow = escrows.find((item) => item.contractId === contractId) ?? escrows[0];
  if (!escrow) throw new EscrowError("ESCROW_REJECTED", "No se encontró el escrow indicado.");

  const reported = balances.find((item) => item.address === contractId)?.balance ?? escrow.balance;
  return toState(escrow, contractId, fromApiNumber(reported), verify(escrow, deps, seals));
}

/**
 * Busca el escrow de una campaña sin depender de la base de datos: el que la
 * fundación controla, cuyo identificador es el de la campaña y cuyos fondos
 * solo puede recibir la wallet de la organización. Devuelve null si no existe.
 */
export async function findCampaignEscrow(
  input: { campaignId: string; organizationAddress: string },
  deps: EscrowDeps,
): Promise<EscrowState | null> {
  const campaignId = requireCampaignId(input?.campaignId);
  const organization = requireAccount(input?.organizationAddress, "organizationAddress");
  const [escrows, seals] = await Promise.all([
    deps.client.getEscrowsByRole({ role: "approver", roleAddress: deps.foundationAddress, engagementId: campaignId }),
    readSealEntries(sealDepsOf(deps)).catch(() => null),
  ]);
  const mine = escrows
    .filter((escrow) => isContractAddress(escrow.contractId) && escrow.engagementId === campaignId && foundationControls(escrow, deps))
    .filter((escrow) => escrow.roles?.serviceProvider === organization)
    .filter((escrow) => (escrow.milestones ?? []).every((milestone) => milestone.receiver === organization))
    .sort((a, b) => (a.createdAt?._seconds ?? 0) - (b.createdAt?._seconds ?? 0));
  const escrow = mine[0];
  return escrow ? toState(escrow, escrow.contractId, fromApiNumber(escrow.balance), verify(escrow, deps, seals)) : null;
}

/**
 * Escrows que pueden mostrarse al público: los que controla la fundación y
 * pertenecen a una organización con sello vigente en Stellar. Cualquiera puede
 * crear un escrow que nombre a la fundación, por eso se exige el sello.
 */
export async function listPublicEscrows(deps: EscrowDeps): Promise<EscrowState[]> {
  const [escrows, seals] = await Promise.all([
    deps.client.getEscrowsByRole({ role: "approver", roleAddress: deps.foundationAddress }),
    readSealEntries(sealDepsOf(deps)),
  ]);
  return escrows
    .filter((escrow) => isContractAddress(escrow.contractId) && foundationControls(escrow, deps))
    .map((escrow) => toState(escrow, escrow.contractId, fromApiNumber(escrow.balance), verify(escrow, deps, seals)))
    .filter((state) => state.verification.organizationSeal === true);
}
