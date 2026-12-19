// Ejecuta en Stellar testnet el ciclo real del Sello Renova a través de las
// rutas de la aplicación: emitir, verificar y revocar. No requiere la API key
// de Trustless Work.
//
//   1. node --use-system-ca scripts/stellar/preparar-cuentas-testnet.mjs
//   2. NODE_OPTIONS=--use-system-ca npm run dev        (en otra terminal)
//   3. node --use-system-ca scripts/stellar/flujo-sello-testnet.mjs [http://localhost:3000]
import { STELLAR_NETWORK, fail, loadTestKeypairs, readEnvFile, signXdr } from "./entorno.mjs";

const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const steps = [];

async function api(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  }).catch((cause) => {
    throw new Error(`No se pudo conectar con la aplicación en ${baseUrl} (${cause.message}). ¿Está corriendo "npm run dev"?`);
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.error ?? { code: `HTTP_${response.status}`, message: "Respuesta inesperada de la aplicación." };
    const error = new Error(`${method} ${path} -> ${detail.code}: ${detail.message}${detail.upstreamMessage ? ` (${detail.upstreamMessage})` : ""}`);
    error.detail = detail;
    throw error;
  }
  return data;
}

async function status(seal) {
  return (await api("GET", `/api/seals/verify?${new URLSearchParams(seal)}`)).status;
}

async function verify(seal, expected, label) {
  const current = await status(seal);
  if (current !== expected) throw new Error(`${label}: se esperaba "${expected}" y Stellar informa "${current}".`);
  console.log(`✔ ${label}: ${current}`);
}

async function execute(step, path, body, keypair) {
  const preparedTx = await api("POST", path, body);
  const result = await api("POST", "/api/seals/submit", { signedXdr: signXdr(preparedTx.unsignedXdr, keypair) });
  steps.push({ step, ...result });
  console.log(`✔ ${step}: ${result.status}${result.ledger ? ` en ledger ${result.ledger}` : ""}\n    ${result.explorerUrl}`);
}

try {
  const { foundation, organization, donor } = loadTestKeypairs();
  if (readEnvFile().get("RENOVA_FOUNDATION_PUBLIC_KEY") !== foundation.publicKey()) {
    throw new Error("RENOVA_FOUNDATION_PUBLIC_KEY no es la cuenta de fundación de prueba; este script no puede firmar por otra wallet.");
  }
  const seal = { organizationId: "ORG-DEMO-001", organizationAddress: organization.publicKey(), emissionId: `EMISION-${Date.now()}` };
  console.log(`Aplicación: ${baseUrl}\nRed: Stellar ${STELLAR_NETWORK.name}\nEmisor: ${foundation.publicKey()}\n`);

  // Una ejecución anterior interrumpida pudo dejar el sello emitido.
  if ((await status(seal)) !== "absent") {
    await execute("Revocar sello de una ejecución anterior", "/api/seals/revoke", { organizationId: seal.organizationId }, foundation);
  }
  await verify(seal, "absent", "Antes de emitir");
  await execute("Emitir sello", "/api/seals/issue", seal, foundation);
  await verify(seal, "valid", "Sello emitido");
  await verify({ ...seal, organizationAddress: donor.publicKey() }, "mismatch", "Mismo sello presentado con otra wallet");

  // Una cuenta distinta a la fundación no debe poder revocar.
  const revocation = await api("POST", "/api/seals/revoke", { organizationId: seal.organizationId });
  const forged = await api("POST", "/api/seals/submit", { signedXdr: signXdr(revocation.unsignedXdr, donor) }).then(
    () => true,
    (error) => console.log(`✔ Revocación firmada por otra cuenta rechazada (${error.detail?.code ?? "error"})`),
  );
  if (forged === true) throw new Error("FALLO DE SEGURIDAD: una cuenta distinta a la fundación logró revocar el sello.");
  await verify(seal, "valid", "Tras el intento rechazado");

  await execute("Revocar sello", "/api/seals/revoke", { organizationId: seal.organizationId }, foundation);
  await verify(seal, "absent", "Sello revocado");

  console.log(`\n| Paso | Estado | Transacción |\n|---|---|---|`);
  for (const { step, status, txHash, explorerUrl } of steps) console.log(`| ${step} | ${status} | [${txHash.slice(0, 12)}…](${explorerUrl}) |`);
} catch (error) {
  fail(error);
}
