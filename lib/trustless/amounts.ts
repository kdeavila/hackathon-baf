import { EscrowError } from "./errors";

/** Los activos de Stellar usan siete decimales; la unidad mínima es el stroop. */
export const ASSET_DECIMALS = 7;

const STROOPS_PER_UNIT = BigInt(10) ** BigInt(ASSET_DECIMALS);
const DECIMAL_PATTERN = /^\d{1,8}(\.\d{1,7})?$/;

/**
 * Valida un monto escrito en unidades del activo ("2.5" = 2.5 USDC) y lo
 * devuelve sin ceros sobrantes. Se exige texto para no perder precisión.
 */
export function parseAssetAmount(value: unknown, field: string): string {
  if (typeof value !== "string" || !DECIMAL_PATTERN.test(value)) {
    throw new EscrowError(
      "INVALID_REQUEST",
      `El monto "${field}" debe ser texto decimal en unidades del activo, con máximo ${ASSET_DECIMALS} decimales (ejemplo: "2.5").`,
      { field },
    );
  }
  if (toStroops(value) <= BigInt(0)) {
    throw new EscrowError("INVALID_REQUEST", `El monto "${field}" debe ser mayor que cero.`, { field });
  }
  return fromStroops(toStroops(value));
}

/** "2.5" -> 25000000n. Asume un monto ya validado. */
export function toStroops(amount: string): bigint {
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * STROOPS_PER_UNIT + BigInt(fraction.padEnd(ASSET_DECIMALS, "0"));
}

/** 25000000n -> "2.5". */
export function fromStroops(stroops: bigint): string {
  const whole = stroops / STROOPS_PER_UNIT;
  const fraction = (stroops % STROOPS_PER_UNIT).toString().padStart(ASSET_DECIMALS, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function sumAmounts(amounts: string[]): string {
  return fromStroops(amounts.reduce((total, amount) => total + toStroops(amount), BigInt(0)));
}

/**
 * Trustless Work V1 recibe los montos como número JSON. El patrón validado
 * limita a 15 dígitos significativos, que un número de JavaScript conserva.
 */
export function toApiNumber(amount: string): number {
  return Number(amount);
}

/** Convierte un saldo numérico del indexador a texto decimal del activo. */
export function fromApiNumber(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return fromStroops(BigInt(Math.round(value * Number(STROOPS_PER_UNIT))));
}
