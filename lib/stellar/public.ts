/**
 * Constantes y utilidades de Stellar sin dependencias, seguras para el
 * navegador. El resto de `lib/stellar` usa el SDK y es solo para el servidor.
 */

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const EXPLORER_URL = "https://stellar.expert/explorer/testnet";

/** Activo en el que se dona y se libera. Es USDC de testnet: no tiene valor. */
export const TEST_ASSET_CODE = "USDC";

/**
 * Emisión del sello. La aplicación aún no guarda un historial de emisiones,
 * así que todas las habilitaciones usan este identificador.
 */
export const SEAL_EMISSION_ID = "emision-1";

/**
 * Equivalencia ilustrativa para la demo: 100.000 COP se representan como
 * 1 USDC de prueba. No es una tasa de cambio.
 */
export const COP_PER_TEST_UNIT = 100_000;

/** Convierte pesos a unidades del activo de prueba, como texto decimal exacto. */
export function copToTestAsset(amountCop: number): string {
  if (!Number.isSafeInteger(amountCop) || amountCop <= 0) return "0";
  const scale = BigInt(10_000_000);
  const stroops = (BigInt(amountCop) * scale) / BigInt(COP_PER_TEST_UNIT);
  const fraction = (stroops % scale).toString().padStart(7, "0").replace(/0+$/, "");
  return fraction ? `${stroops / scale}.${fraction}` : (stroops / scale).toString();
}

export const transactionUrl = (hash: string) => `${EXPLORER_URL}/tx/${hash}`;
export const contractUrl = (contractId: string) => `${EXPLORER_URL}/contract/${contractId}`;
export const accountUrl = (address: string) => `${EXPLORER_URL}/account/${address}`;

/** Comprobación de forma para formularios; el servidor valida la dirección completa. */
export const looksLikeAccount = (value: string) => /^G[A-Z2-7]{55}$/.test(value);

/** "GB5I…AW43": suficiente para reconocer una cuenta sin ocupar la pantalla. */
export const shortAddress = (address: string) => (address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address);
