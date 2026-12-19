import { Networks, StrKey } from "@stellar/stellar-sdk";

/** La integración opera únicamente en la red de pruebas de Stellar. */
export const STELLAR_NETWORK = {
  name: "testnet",
  passphrase: Networks.TESTNET,
  horizonUrl: "https://horizon-testnet.stellar.org",
  rpcUrl: "https://soroban-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerUrl: "https://stellar.expert/explorer/testnet",
} as const;

/**
 * USDC de testnet. No tiene valor ni representa una tasa de cambio.
 * `contractId` es el contrato del activo (SAC) que usa el escrow.
 */
export const TEST_ASSET = {
  code: "USDC",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  contractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
} as const;

export type AssetRef = { code: string; issuer: string };

/** Cuenta de usuario: dirección pública que empieza por G. */
export function isAccountAddress(value: unknown): value is string {
  return typeof value === "string" && StrKey.isValidEd25519PublicKey(value);
}

/** Contrato (por ejemplo un escrow): dirección que empieza por C. */
export function isContractAddress(value: unknown): value is string {
  return typeof value === "string" && StrKey.isValidContract(value);
}

export function isTransactionHash(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function transactionUrl(hash: string): string {
  return `${STELLAR_NETWORK.explorerUrl}/tx/${hash}`;
}

export function contractUrl(contractId: string): string {
  return `${STELLAR_NETWORK.explorerUrl}/contract/${contractId}`;
}

export function accountUrl(address: string): string {
  return `${STELLAR_NETWORK.explorerUrl}/account/${address}`;
}
