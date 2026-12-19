// Prepara las cuentas de prueba en Stellar testnet. Es seguro repetirlo: solo
// hace lo que falte.
//
//   node --use-system-ca scripts/stellar/preparar-cuentas-testnet.mjs
//
// 1. Genera tres cuentas (fundación, organización, donante) y guarda sus claves
//    secretas en .env.local. Solo imprime las direcciones públicas.
// 2. Les da XLM de prueba con Friendbot.
// 3. Abre la trustline de USDC en la fundación (Trustless Work la exige al rol
//    de plataforma), la organización (para recibir) y el donante.
// 4. Compra USDC de prueba para el donante en el mercado de testnet.
import { BASE_FEE, Asset, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { STELLAR_NETWORK, USDC, appendEnv, fail, horizon, loadTestKeypairs, readEnvFile, usdcBalance } from "./entorno.mjs";

const DONOR_USDC = "20";
const MAX_XLM_TO_SPEND = "500";

async function exists(publicKey) {
  try {
    await horizon.loadAccount(publicKey);
    return true;
  } catch (error) {
    if (error?.response?.status === 404) return false;
    throw error;
  }
}

async function fundWithFriendbot(publicKey) {
  if (await exists(publicKey)) return "ya existía";
  const response = await fetch(`${STELLAR_NETWORK.friendbotUrl}/?addr=${publicKey}`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Friendbot respondió ${response.status} para ${publicKey}`);
  return "creada con XLM de prueba";
}

async function submit(keypair, operations) {
  const account = await horizon.loadAccount(keypair.publicKey());
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: STELLAR_NETWORK.passphrase });
  operations.forEach((operation) => builder.addOperation(operation));
  const transaction = builder.setTimeout(120).build();
  transaction.sign(keypair);
  const result = await horizon.submitTransaction(transaction);
  return result.hash;
}

async function ensureTrustline(keypair) {
  if ((await usdcBalance(keypair.publicKey())) !== null) return null;
  return submit(keypair, [Operation.changeTrust({ asset: USDC })]);
}

async function ensureDonorFunds(keypair) {
  const balance = Number(await usdcBalance(keypair.publicKey()));
  if (balance >= Number(DONOR_USDC)) return null;
  return submit(keypair, [
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: MAX_XLM_TO_SPEND,
      destination: keypair.publicKey(),
      destAsset: USDC,
      destAmount: DONOR_USDC,
      path: [],
    }),
  ]);
}

try {
  const keypairs = loadTestKeypairs({ create: true });
  const transactions = [];
  const note = (step, hash) => hash && transactions.push({ step, hash });

  for (const [role, keypair] of Object.entries(keypairs)) {
    console.log(`${role.padEnd(12)} ${keypair.publicKey()}  (${await fundWithFriendbot(keypair.publicKey())})`);
  }

  note("trustline USDC de la fundación", await ensureTrustline(keypairs.foundation));
  note("trustline USDC de la organización", await ensureTrustline(keypairs.organization));
  note("trustline USDC del donante", await ensureTrustline(keypairs.donor));
  note(`compra de ${DONOR_USDC} USDC de prueba para el donante`, await ensureDonorFunds(keypairs.donor));

  if (!readEnvFile().has("RENOVA_FOUNDATION_PUBLIC_KEY")) {
    appendEnv("RENOVA_FOUNDATION_PUBLIC_KEY", keypairs.foundation.publicKey());
    console.log("\nSe agregó RENOVA_FOUNDATION_PUBLIC_KEY a .env.local con la cuenta de fundación de prueba.");
  }

  console.log("\nSaldos USDC de prueba:");
  console.log(`  organización: ${await usdcBalance(keypairs.organization.publicKey())}`);
  console.log(`  donante:      ${await usdcBalance(keypairs.donor.publicKey())}`);

  console.log(transactions.length ? "\nTransacciones enviadas:" : "\nNo hizo falta enviar transacciones: las cuentas ya estaban listas.");
  for (const { step, hash } of transactions) {
    console.log(`  ${step}\n    ${STELLAR_NETWORK.explorerUrl}/tx/${hash}`);
  }
} catch (error) {
  fail(error);
}
