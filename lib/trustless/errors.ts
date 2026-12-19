/** Códigos estables que la aplicación puede usar para decidir qué mostrar. */
export type EscrowErrorCode =
  | "CONFIG_MISSING"
  | "INVALID_REQUEST"
  | "UNAUTHORIZED"
  | "RATE_LIMITED"
  | "ESCROW_REJECTED"
  | "TRANSACTION_FAILED"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR";

const HTTP_STATUS: Record<EscrowErrorCode, number> = {
  CONFIG_MISSING: 503,
  INVALID_REQUEST: 400,
  UNAUTHORIZED: 502,
  RATE_LIMITED: 429,
  ESCROW_REJECTED: 422,
  TRANSACTION_FAILED: 422,
  NETWORK_ERROR: 504,
  UPSTREAM_ERROR: 502,
};

const RETRYABLE: ReadonlySet<EscrowErrorCode> = new Set(["RATE_LIMITED", "NETWORK_ERROR", "UPSTREAM_ERROR"]);

export type EscrowErrorBody = {
  error: {
    code: EscrowErrorCode;
    message: string;
    retryable: boolean;
    /** Campo de la solicitud que causó el error, si aplica. */
    field?: string;
    /** Mensaje original de Trustless Work o de Stellar, sin traducir. */
    upstreamMessage?: string;
    /** Transacción relacionada, cuando alcanzó a enviarse a la red. */
    txHash?: string;
  };
};

type EscrowErrorExtra = { field?: string; upstreamMessage?: string; txHash?: string };

export class EscrowError extends Error {
  readonly code: EscrowErrorCode;
  readonly field?: string;
  readonly upstreamMessage?: string;
  readonly txHash?: string;

  constructor(code: EscrowErrorCode, message: string, extra: EscrowErrorExtra = {}) {
    super(message);
    this.name = "EscrowError";
    this.code = code;
    this.field = extra.field;
    this.upstreamMessage = extra.upstreamMessage;
    this.txHash = extra.txHash;
  }

  /** Estado HTTP con el que nuestras rutas responden este error. */
  get httpStatus(): number {
    return HTTP_STATUS[this.code];
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code);
  }

  toBody(): EscrowErrorBody {
    return {
      error: {
        code: this.code,
        message: this.message,
        retryable: this.retryable,
        ...(this.field ? { field: this.field } : {}),
        ...(this.upstreamMessage ? { upstreamMessage: this.upstreamMessage } : {}),
        ...(this.txHash ? { txHash: this.txHash } : {}),
      },
    };
  }
}

/** Reglas del contrato que Trustless Work V1 informa solo como texto en inglés. */
const KNOWN_REJECTIONS: Array<[RegExp, string]> = [
  [/only the approver/i, "Solo la wallet aprobadora del escrow puede aprobar este hito."],
  [/only the release signer/i, "Solo la wallet autorizada para liberar puede liberar los fondos."],
  [/only the service provider/i, "Solo la wallet de la organización puede reportar el avance del hito."],
  [/already been approved/i, "Este hito ya había sido aprobado."],
  [/already released/i, "Los fondos de este hito ya fueron liberados."],
  [/must be completed to release/i, "El hito debe estar aprobado antes de liberar sus fondos."],
  [/escrow balance must be/i, "El saldo del escrow no alcanza para liberar este hito."],
  [/opened for dispute/i, "El hito está en disputa y no puede liberarse."],
  [/invalid milestone index/i, "El hito indicado no existe en el escrow."],
  [/escrow not found|no escrow found/i, "No se encontró el escrow indicado."],
  [/amount cannot be (zero|equal to or less)/i, "El monto debe ser mayor que cero."],
  [/more than 50 milestones/i, "Un escrow admite como máximo 50 hitos."],
  [/does not have the required asset/i, "Una de las wallets del escrow no tiene trustline de USDC. Debe agregarla antes de continuar."],
  [/tx_bad_auth/i, "La transacción no fue firmada por la wallet autorizada para esta operación."],
];

function readMessage(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const message = (body as { message?: unknown }).message;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.filter((item) => typeof item === "string").join("; ");
  return undefined;
}

/** Convierte una respuesta fallida de Trustless Work en un error de la aplicación. */
export function errorFromTrustlessResponse(httpStatus: number, body: unknown): EscrowError {
  const upstreamMessage = readMessage(body);
  const extra = { upstreamMessage };

  if (httpStatus === 401 || httpStatus === 403) {
    return new EscrowError("UNAUTHORIZED", "Trustless Work rechazó la API key configurada en el servidor.", extra);
  }
  if (httpStatus === 429) {
    return new EscrowError("RATE_LIMITED", "Se alcanzó el límite de solicitudes de Trustless Work. Intenta de nuevo en un minuto.", extra);
  }
  const known = KNOWN_REJECTIONS.find(([pattern]) => upstreamMessage !== undefined && pattern.test(upstreamMessage));
  if (known) return new EscrowError("ESCROW_REJECTED", known[1], extra);

  if (httpStatus === 400) {
    return new EscrowError("INVALID_REQUEST", "Trustless Work no aceptó los datos de la operación.", extra);
  }

  if (upstreamMessage && !/unexpected error/i.test(upstreamMessage)) {
    return new EscrowError("ESCROW_REJECTED", "El escrow rechazó la operación.", extra);
  }
  return new EscrowError("UPSTREAM_ERROR", "Trustless Work no pudo procesar la operación.", extra);
}
