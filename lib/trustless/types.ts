/**
 * Tipos del API REST V1 de Trustless Work (escrow Multi-Release).
 * Fuente: Swagger de testnet, https://dev.api.trustlesswork.com/docs
 */

/** Direcciones Stellar (G...) que el contrato autoriza para cada acción. */
export type TrustlessRoles = {
  /** Aprueba hitos. */
  approver: string;
  /** Reporta avance y evidencia del hito. */
  serviceProvider: string;
  /** Recibe la comisión de plataforma y puede editar el escrow antes de financiarlo. */
  platformAddress: string;
  /** Libera los fondos de un hito aprobado. */
  releaseSigner: string;
  /** Resuelve disputas. */
  disputeResolver: string;
};

export type TrustlessMilestoneInput = {
  description: string;
  /** Unidades del activo, no stroops: 2.5 significa 2.5 USDC. */
  amount: number;
  /** Cuenta que recibe los fondos del hito. Debe tener trustline del activo. */
  receiver: string;
};

export type TrustlessTrustline = {
  /** Código del activo, por ejemplo "USDC". */
  symbol: string;
  /** Cuenta emisora del activo (G...). */
  address: string;
};

export type DeployMultiReleasePayload = {
  /** Cuenta que firma y paga el despliegue. */
  signer: string;
  engagementId: string;
  title: string;
  description: string;
  roles: TrustlessRoles;
  /** Porcentaje: 1 significa 1 %. */
  platformFee: number;
  milestones: TrustlessMilestoneInput[];
  trustline: TrustlessTrustline;
};

export type FundEscrowPayload = {
  contractId: string;
  signer: string;
  amount: number;
};

export type ApproveMilestonePayload = {
  contractId: string;
  /** Posición del hito desde cero, enviada como texto. */
  milestoneIndex: string;
  approver: string;
};

export type ChangeMilestoneStatusPayload = {
  contractId: string;
  milestoneIndex: string;
  newStatus: string;
  newEvidence: string;
  serviceProvider: string;
};

export type ReleaseMilestoneFundsPayload = {
  contractId: string;
  milestoneIndex: string;
  releaseSigner: string;
};

/** Respuesta de los endpoints de escritura: una transacción sin firmar. */
export type UnsignedTransactionResponse = {
  status: string;
  unsignedTransaction: string;
};

export type SendTransactionResponse = {
  status: string;
  message?: string;
  /** Solo en despliegues: dirección (C...) del nuevo escrow. */
  contractId?: string;
  escrow?: unknown;
};

export type IndexedMilestone = {
  description: string;
  amount?: number;
  status?: string;
  evidence?: string;
  receiver?: string;
  flags?: {
    approved?: boolean;
    disputed?: boolean;
    released?: boolean;
    resolved?: boolean;
  };
};

/** Escrow tal como lo devuelve el indexador de Trustless Work. */
export type IndexedEscrow = {
  contractId: string;
  type?: string;
  engagementId?: string;
  title?: string;
  description?: string;
  signer?: string;
  platformFee?: number;
  balance?: number;
  isActive?: boolean;
  roles?: Partial<TrustlessRoles>;
  milestones?: IndexedMilestone[];
  trustline?: { address?: string; name?: string; symbol?: string };
  createdAt?: { _seconds?: number };
};

export type EscrowBalance = {
  address: string;
  balance: number;
};
