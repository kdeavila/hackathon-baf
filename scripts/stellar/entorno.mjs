// Utilidades compartidas por los scripts de prueba en Stellar testnet.
// Las claves secretas de prueba viven solo en .env.local (ignorado por Git) y
// nunca se imprimen. No usar estas cuentas ni este mecanismo fuera de testnet.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Asset, Horizon, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import "../../tests/soporte/resolver-ts.mjs";

// Import dinámico: el gancho anterior debe estar registrado antes de resolver módulos de lib/.
const { STELLAR_NETWORK, TEST_ASSET } = await import("../../lib/stellar/network.ts");

export { STELLAR_NETWORK, TEST_ASSET };

export const ENV_FILE = ".env.local";
export const USDC = new Asset(TEST_ASSET.code, TEST_ASSET.issuer);
export const horizon = new Horizon.Server(STELLAR_NETWORK.horizonUrl);

/** Cuentas de prueba y la variable donde se guarda la clave secreta de cada una. */
export const TEST_ACCOUNTS = {
  foundation: "STELLAR_TEST_FOUNDATION_SECRET",
  organization: "STELLAR_TEST_ORGANIZATION_SECRET",
  donor: "STELLAR_TEST_DONOR_SECRET",
};

export function readEnvFile() {
  const values = new Map();
  if (!existsSync(ENV_FILE)) return values;
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match) values.set(match[1], match[2].replace(/^["']|["']$/g, ""));
  }
  return values;
}

/** Agrega una variable a .env.local sin tocar las existentes. */
export function appendEnv(name, value) {
  const needsNewline = existsSync(ENV_FILE) && !readFileSync(ENV_FILE, "utf8").endsWith("\n");
  appendFileSync(ENV_FILE, `${needsNewline ? "\n" : ""}${name}=${value}\n`, { mode: 0o600 });
}

/** Lee las cuentas de prueba; con `create` genera y guarda las que falten. */
export function loadTestKeypairs({ create = false } = {}) {
  const env = readEnvFile();
  const keypairs = {};
  for (const [role, variable] of Object.entries(TEST_ACCOUNTS)) {
    let secret = env.get(variable);
    if (!secret) {
      if (!create) throw new Error(`Falta ${variable} en ${ENV_FILE}. Ejecuta primero preparar-cuentas-testnet.mjs.`);
      const generated = Keypair.random();
      secret = generated.secret();
      appendEnv(variable, secret);
    }
    keypairs[role] = Keypair.fromSecret(secret);
  }
  return keypairs;
}

/** Firma una transacción de testnet, como haría la wallet del usuario. */
export function signXdr(xdr, keypair) {
  const transaction = TransactionBuilder.fromXDR(xdr, STELLAR_NETWORK.passphrase);
  transaction.sign(keypair);
  return transaction.toXDR();
}

/** Saldo del activo de prueba, o null si la cuenta no tiene trustline. */
export async function usdcBalance(publicKey) {
  const account = await horizon.loadAccount(publicKey);
  const line = account.balances.find((balance) => balance.asset_code === USDC.code && balance.asset_issuer === USDC.issuer);
  return line ? line.balance : null;
}

/** Convierte errores frecuentes en una indicación útil y termina el script. */
export function fail(error) {
  const cause = error?.cause?.code ?? error?.cause?.cause?.code ?? "";
  console.error(`\nERROR: ${error?.message ?? error}`);
  if (/SELF_SIGNED_CERT|UNABLE_TO_VERIFY|CERT_/.test(`${cause} ${error?.message}`)) {
    console.error("La red inspecciona TLS. Ejecuta el script con: node --use-system-ca <script>");
  }
  const extras = error?.response?.data?.extras?.result_codes;
  if (extras) console.error("Códigos de Stellar:", JSON.stringify(extras));
  process.exit(1);
}
