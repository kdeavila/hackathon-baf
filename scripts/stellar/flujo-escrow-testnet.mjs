// Ejecuta en Stellar testnet el flujo real de una campaña a través de las
// rutas de la aplicación: la fundación sella a la organización, esta activa el
// recaudo de su campaña, un donante aporta y la fundación aprueba y libera un hito.
// Firma con las cuentas de prueba, como lo harían las wallets de cada rol.
//
//   1. node --use-system-ca scripts/stellar/preparar-cuentas-testnet.mjs
//   2. Agregar TRUSTLESS_WORK_API_KEY a .env.local
//   3. NODE_OPTIONS=--use-system-ca npm run dev        (en otra terminal)
//   4. node --use-system-ca scripts/stellar/flujo-escrow-testnet.mjs [http://localhost:3000]
import { SEAL_EMISSION_ID } from "../../lib/stellar/public.ts";
import { STELLAR_NETWORK, fail, loadTestKeypairs, readEnvFile, signXdr, usdcBalance } from "./entorno.mjs";

const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const MILESTONES = [
  { description: "Compra inicial de tambores", amount: "5" },
  { description: "Compra de accesorios", amount: "2.5" },
  { description: "Compra de equipo de sonido", amount: "2.5" },
];
const ORGANIZATION_ID = "ORG-DEMO-ESCROW";
const steps = [];

async function api(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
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

/** Prepara una operación, la firma con la cuenta del rol y la envía. */
async function execute(step, path, body, keypair, submitPath = "/api/escrow/submit") {
  const preparedTx = await api("POST", path, body);
  if (preparedTx.signer !== keypair.publicKey()) {
    throw new Error(`${step}: la aplicación pide la firma de ${preparedTx.signer}, que no es la cuenta de prueba de ese rol.`);
  }
  const result = await api("POST", submitPath, { signedXdr: signXdr(preparedTx.unsignedXdr, keypair) });
  steps.push({ step, ...result });
  console.log(`✔ ${step}: ${result.status}${result.ledger ? ` en ledger ${result.ledger}` : ""}\n    ${result.explorerUrl}`);
  return result;
}

async function showState(contractId, label) {
  const state = await api("GET", `/api/escrow/${contractId}`);
  const milestones = state.milestones.map((m) => `#${m.index} ${m.amount} ${m.released ? "liberado" : m.approved ? "aprobado" : m.status}`).join(" | ");
  console.log(`  ${label}: saldo ${state.balance} de ${state.target} ${state.asset.code}; liberado ${state.released}. Hitos: ${milestones}`);
  return state;
}

try {
  const { foundation, organization, donor } = loadTestKeypairs();
  if (readEnvFile().get("RENOVA_FOUNDATION_PUBLIC_KEY") !== foundation.publicKey()) {
    throw new Error("RENOVA_FOUNDATION_PUBLIC_KEY no es la cuenta de fundación de prueba; este script no puede firmar por otra wallet.");
  }
  const receivedBefore = Number(await usdcBalance(organization.publicKey()));
  console.log(`Aplicación: ${baseUrl}\nRed: Stellar ${STELLAR_NETWORK.name}\n`);

  const campaign = {
    campaignId: `REN-DEMO-${Date.now()}`,
    title: "Tambores para nuestra comunidad",
    description: "Campaña de demostración en testnet. Montos ilustrativos en USDC de prueba.",
    organizationId: ORGANIZATION_ID,
    organizationAddress: organization.publicKey(),
    milestones: MILESTONES,
  };
  const seal = { organizationId: ORGANIZATION_ID, organizationAddress: organization.publicKey(), emissionId: SEAL_EMISSION_ID };

  // Sin sello vigente la organización no puede activar el recaudo.
  const unsealed = await api("POST", "/api/escrow/create", { ...campaign, organizationId: "ORG-SIN-SELLO" }).then(
    () => true,
    (error) => console.log(`✔ Activación sin sello rechazada (${error.detail?.code ?? "error"})`),
  );
  if (unsealed === true) throw new Error("FALLO DE SEGURIDAD: una organización sin sello logró preparar un escrow.");

  if ((await api("GET", `/api/seals/verify?${new URLSearchParams(seal)}`)).status !== "valid") {
    await execute("Sello de la organización", "/api/seals/issue", seal, foundation, "/api/seals/submit");
  }

  const created = await execute("Activar recaudo (crear escrow)", "/api/escrow/create", campaign, organization);
  const contractId = created.contractId;
  if (!contractId) throw new Error("La creación se confirmó, pero no se obtuvo la dirección del escrow.");
  console.log(`  Escrow: ${STELLAR_NETWORK.explorerUrl}/contract/${contractId}`);

  // La aplicación debe encontrar el recaudo por el identificador de la campaña, sin base de datos.
  const lookup = `/api/escrow/campaign/${campaign.campaignId}?organizationAddress=${organization.publicKey()}`;
  let found = null;
  for (let attempt = 0; attempt < 6 && !found; attempt += 1) {
    found = (await api("GET", lookup)).escrow;
    if (!found) await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  if (found?.contractId !== contractId) throw new Error("La búsqueda por campaña no devolvió el escrow recién creado.");
  const listed = (await api("GET", "/api/escrow")).escrows.some((item) => item.contractId === contractId);
  if (!listed) throw new Error("El escrow no aparece en el listado público de recaudos.");
  console.log("✔ Recaudo encontrado por campaña y visible en el listado público");

  const duplicate = await api("POST", "/api/escrow/create", campaign).then(
    () => true,
    (error) => console.log(`✔ Segundo recaudo para la misma campaña rechazado (${error.detail?.code ?? "error"})\n`),
  );
  if (duplicate === true) throw new Error("Se permitió preparar un segundo escrow para la misma campaña.");
  // Una cuenta sin el rol no debe poder aprobar: el contrato exige la firma de la fundación.
  const approval = await api("POST", "/api/escrow/approve", { contractId, milestoneIndex: 0 });
  const forged = await api("POST", "/api/escrow/submit", { signedXdr: signXdr(approval.unsignedXdr, donor) }).then(
    () => true,
    (error) => console.log(`✔ Aprobación firmada por el donante rechazada (${error.detail?.code ?? "error"})\n`),
  );
  if (forged === true) throw new Error("FALLO DE SEGURIDAD: una cuenta sin el rol logró aprobar el hito.");

  await execute("Donación 1 (3 USDC)", "/api/escrow/fund", { contractId, donorAddress: donor.publicKey(), amount: "3" }, donor);
  await execute("Donación 2 (2 USDC)", "/api/escrow/fund", { contractId, donorAddress: donor.publicKey(), amount: "2" }, donor);
  await showState(contractId, "Tras donar");

  await execute("Evidencia del hito 0", "/api/escrow/evidence", {
    contractId,
    milestoneIndex: 0,
    organizationAddress: organization.publicKey(),
    evidenceRef: "evidencia-demo-001",
  }, organization);
  await execute("Aprobar hito 0", "/api/escrow/approve", { contractId, milestoneIndex: 0 }, foundation);

  // El saldo cubre solo el primer hito: así se comprueba si la liberación parcial es posible.
  try {
    await execute("Liberar hito 0 con financiación parcial", "/api/escrow/release", { contractId, milestoneIndex: 0 }, foundation);
  } catch (error) {
    if (error.detail?.code !== "ESCROW_REJECTED" && error.detail?.code !== "TRANSACTION_FAILED") throw error;
    console.log(`✖ Liberación con financiación parcial rechazada: ${error.message}\n  Se completa la meta y se reintenta.`);
    await execute("Donación 3 (5 USDC, completa la meta)", "/api/escrow/fund", { contractId, donorAddress: donor.publicKey(), amount: "5" }, donor);
    await execute("Liberar hito 0 con la meta completa", "/api/escrow/release", { contractId, milestoneIndex: 0 }, foundation);
  }

  await showState(contractId, "Estado final");
  const received = (Number(await usdcBalance(organization.publicKey())) - receivedBefore).toFixed(7);
  console.log(`  La organización recibió ${received} USDC de prueba.\n`);

  // Sin sello vigente, las campañas de prueba dejan de aparecer en el listado público de la aplicación.
  await execute("Retirar el sello de prueba", "/api/seals/revoke", { organizationId: ORGANIZATION_ID }, foundation, "/api/seals/submit");

  console.log(`Escrow: ${contractId}\n\n| Paso | Estado | Transacción |\n|---|---|---|`);
  for (const { step, status, txHash, explorerUrl } of steps) console.log(`| ${step} | ${status} | [${txHash.slice(0, 12)}…](${explorerUrl}) |`);
} catch (error) {
  fail(error);
}
