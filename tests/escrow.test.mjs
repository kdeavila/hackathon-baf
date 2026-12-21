import { test } from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import "./soporte/resolver-ts.mjs";

const escrow = await import("../lib/trustless/escrow.ts");
const { EscrowError } = await import("../lib/trustless/errors.ts");
const { readSignedTransaction } = await import("../lib/stellar/transactions.ts");
const { sealHash } = await import("../lib/stellar/seal.ts");
const { copToTestAsset, SEAL_EMISSION_ID } = await import("../lib/stellar/public.ts");

const foundation = Keypair.random();
const organization = Keypair.random();
const donor = Keypair.random();
const CONTRACT = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

function buildXdr(signer, operation, sign = true) {
  const tx = new TransactionBuilder(new Account(signer.publicKey(), "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  if (sign) tx.sign(signer);
  return { xdr: tx.toXDR(), hash: Buffer.from(tx.hash()).toString("hex") };
}

const contractCall = Operation.invokeContractFunction({ contract: CONTRACT, function: "approve_milestone", args: [] });
const payment = Operation.manageData({ name: "otra", value: "cosa" });

/** Cliente falso: registra las cargas y devuelve una transacción sin firmar. */
function fakeDeps(overrides = {}) {
  const calls = {};
  const unsigned = buildXdr(foundation, contractCall, false);
  const record = (name) => async (payload) => {
    calls[name] = payload;
    return { status: "SUCCESS", unsignedTransaction: unsigned.xdr };
  };
  const client = {
    deployMultiRelease: record("deploy"),
    fundEscrow: record("fund"),
    approveMilestone: record("approve"),
    releaseMilestoneFunds: record("release"),
    changeMilestoneStatus: record("evidence"),
    sendTransaction: async () => ({ status: "SUCCESS", contractId: CONTRACT }),
    getEscrowsByRole: async () => [],
    ...overrides.client,
  };
  return { calls, unsigned, deps: { client, foundationAddress: foundation.publicKey(), waitAttempts: 1, waitDelayMs: 0, fetchImpl: overrides.fetchImpl } };
}

const horizon = (status, record = {}) => async () => new Response(JSON.stringify(record), { status });

/** Horizon falso: la cuenta de la fundación con los sellos indicados como [organización, wallet]. */
function sealedAccount(...seals) {
  const data = Object.fromEntries(seals.map(([organizationId, organizationAddress]) => [
    `RENOVA:${organizationId}`,
    sealHash({ organizationId, organizationAddress, emissionId: SEAL_EMISSION_ID }).toString("base64"),
  ]));
  return horizon(200, { sequence: "1", data });
}

/** Escrow tal como lo devuelve el indexador, controlado por la fundación. */
function indexedEscrow(overrides = {}) {
  const wallet = overrides.wallet ?? organization.publicKey();
  return {
    contractId: CONTRACT,
    engagementId: "REN-001",
    title: "Tambores",
    balance: 3,
    createdAt: { _seconds: 100 },
    roles: { approver: foundation.publicKey(), releaseSigner: foundation.publicKey(), serviceProvider: wallet },
    milestones: [{ description: "Tambores", amount: 5, receiver: wallet, flags: {} }],
    ...overrides.fields,
  };
}

const campaign = {
  campaignId: "REN-001",
  title: "Tambores para nuestra comunidad",
  description: "Tambores y equipo de sonido",
  organizationAddress: organization.publicKey(),
  signer: foundation.publicKey(),
  milestones: [
    { description: "Tambores", amount: "5" },
    { description: "Accesorios", amount: "2.5" },
    { description: "Equipo de sonido", amount: "2.5", receiver: donor.publicKey() },
  ],
};

test("al crear, la fundación aprueba y libera y la organización recibe por defecto", async () => {
  const { calls, deps, unsigned } = fakeDeps();
  const result = await escrow.prepareCreateEscrow(campaign, deps);

  assert.deepEqual(result, { operation: "create", network: "testnet", signer: foundation.publicKey(), unsignedXdr: unsigned.xdr, txHash: unsigned.hash });
  assert.equal(calls.deploy.roles.approver, foundation.publicKey());
  assert.equal(calls.deploy.roles.releaseSigner, foundation.publicKey());
  assert.equal(calls.deploy.roles.serviceProvider, organization.publicKey());
  assert.deepEqual(calls.deploy.milestones.map((m) => [m.amount, m.receiver]), [
    [5, organization.publicKey()],
    [2.5, organization.publicKey()],
    [2.5, donor.publicKey()],
  ]);
  assert.equal(calls.deploy.trustline.symbol, "USDC");
});

test("rechaza datos inválidos antes de llamar a Trustless Work e indica el campo", async () => {
  const cases = [
    [{ ...campaign, signer: "no-es-cuenta" }, "signer"],
    [{ ...campaign, organizationAddress: CONTRACT }, "organizationAddress"],
    [{ ...campaign, milestones: [] }, "milestones"],
    [{ ...campaign, milestones: [{ description: "Hito", amount: 5 }] }, "milestones.0.amount"],
    [{ ...campaign, campaignId: "con espacios" }, "campaignId"],
  ];
  for (const [input, field] of cases) {
    const { calls, deps } = fakeDeps();
    await assert.rejects(escrow.prepareCreateEscrow(input, deps), (error) => error.code === "INVALID_REQUEST" && error.field === field);
    assert.equal(calls.deploy, undefined);
  }
  const { deps } = fakeDeps();
  await assert.rejects(escrow.prepareFundEscrow({ contractId: "C123", donorAddress: donor.publicKey(), amount: "1" }, deps), (e) => e.field === "contractId");
  await assert.rejects(escrow.prepareApproveMilestone({ contractId: CONTRACT, milestoneIndex: "0" }, deps), (e) => e.field === "milestoneIndex");
});

test("aprobar y liberar usan siempre la wallet de la fundación configurada en el servidor", async () => {
  const { calls, deps } = fakeDeps();
  const intruder = { contractId: CONTRACT, milestoneIndex: 1, approver: donor.publicKey(), releaseSigner: donor.publicKey() };

  const approval = await escrow.prepareApproveMilestone(intruder, deps);
  const release = await escrow.prepareReleaseMilestone(intruder, deps);

  assert.deepEqual(calls.approve, { contractId: CONTRACT, milestoneIndex: "1", approver: foundation.publicKey() });
  assert.deepEqual(calls.release, { contractId: CONTRACT, milestoneIndex: "1", releaseSigner: foundation.publicKey() });
  assert.equal(approval.signer, foundation.publicKey());
  assert.equal(release.contractId, CONTRACT);
});

test("solo acepta transacciones firmadas que invocan un contrato", () => {
  const signed = buildXdr(foundation, contractCall);
  assert.equal(readSignedTransaction(signed.xdr, ["invokeHostFunction"]).hash, signed.hash);

  for (const xdr of [buildXdr(foundation, contractCall, false).xdr, buildXdr(foundation, payment).xdr, "texto", undefined]) {
    assert.throws(() => readSignedTransaction(xdr, ["invokeHostFunction"]), (error) => error instanceof EscrowError && error.code === "INVALID_REQUEST");
  }
});

test("solo informa confirmada la transacción que Stellar registra como exitosa", async () => {
  const signed = buildXdr(foundation, contractCall);

  const confirmed = await escrow.submitSignedTransaction({ signedXdr: signed.xdr }, fakeDeps({ fetchImpl: horizon(200, { successful: true, ledger: 77 }) }).deps);
  assert.deepEqual(confirmed, {
    status: "confirmed",
    txHash: signed.hash,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${signed.hash}`,
    ledger: 77,
    contractId: CONTRACT,
  });

  const pending = await escrow.submitSignedTransaction({ signedXdr: signed.xdr }, fakeDeps({ fetchImpl: horizon(404) }).deps);
  assert.equal(pending.status, "pending");
  assert.equal(pending.ledger, undefined);

  await assert.rejects(
    escrow.submitSignedTransaction({ signedXdr: signed.xdr }, fakeDeps({ fetchImpl: horizon(200, { successful: false, ledger: 78 }) }).deps),
    (error) => error.code === "TRANSACTION_FAILED" && error.txHash === signed.hash,
  );
});

test("si Trustless Work falla, consulta Stellar antes de decidir el resultado", async () => {
  const signed = buildXdr(foundation, contractCall);
  const failure = new EscrowError("NETWORK_ERROR", "sin respuesta");
  const client = { sendTransaction: async () => { throw failure; } };

  const landed = await escrow.submitSignedTransaction({ signedXdr: signed.xdr }, fakeDeps({ client, fetchImpl: horizon(200, { successful: true, ledger: 9 }) }).deps);
  assert.equal(landed.status, "confirmed");
  assert.equal(landed.contractId, undefined);

  await assert.rejects(escrow.submitSignedTransaction({ signedXdr: signed.xdr }, fakeDeps({ client, fetchImpl: horizon(404) }).deps), (error) => error === failure);
});

test("resume el estado del escrow con montos de texto y totales", async () => {
  const indexed = {
    contractId: CONTRACT,
    engagementId: "REN-001",
    title: "Tambores",
    roles: { approver: foundation.publicKey(), releaseSigner: foundation.publicKey(), serviceProvider: organization.publicKey() },
    milestones: [
      { description: "Tambores", amount: 5, status: "completed", flags: { approved: true, released: true } },
      { description: "Accesorios", amount: 2.5, flags: { approved: false } },
    ],
  };
  const client = { getEscrows: async () => [indexed], getBalances: async () => [{ address: CONTRACT, balance: 2.5 }] };
  const state = await escrow.getEscrowState(CONTRACT, fakeDeps({ client, fetchImpl: sealedAccount(["ORG-1", organization.publicKey()]) }).deps);

  assert.deepEqual(state.verification, { foundationControls: true, organizationSeal: true });

  assert.equal(state.target, "7.5");
  assert.equal(state.released, "5");
  assert.equal(state.balance, "2.5");
  assert.deepEqual(state.milestones.map((m) => [m.index, m.amount, m.approved, m.released]), [[0, "5", true, true], [1, "2.5", false, false]]);
  assert.deepEqual(state.asset, { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" });
});

test("sin variables de entorno informa configuración faltante", () => {
  assert.throws(() => escrow.loadEscrowDeps({}), (error) => error.code === "CONFIG_MISSING" && error.httpStatus === 503);
  assert.throws(() => escrow.loadEscrowDeps({ TRUSTLESS_WORK_API_KEY: "k", RENOVA_FOUNDATION_PUBLIC_KEY: "invalida" }), (error) => error.code === "CONFIG_MISSING");
  assert.equal(escrow.loadEscrowDeps({ TRUSTLESS_WORK_API_KEY: "k", RENOVA_FOUNDATION_PUBLIC_KEY: foundation.publicKey() }).foundationAddress, foundation.publicKey());
});

test("la equivalencia ilustrativa convierte pesos a USDC de prueba sin perder precisión", () => {
  assert.equal(copToTestAsset(1000000), "10");
  assert.equal(copToTestAsset(250000), "2.5");
  assert.equal(copToTestAsset(1), "0.00001");
  assert.equal(copToTestAsset(0), "0");
  assert.equal(copToTestAsset(1.5), "0");
});

const campaignEscrow = {
  campaignId: "REN-001",
  title: "Tambores para nuestra comunidad",
  description: "Tambores y equipo de sonido",
  organizationId: "ORG-1",
  organizationAddress: organization.publicKey(),
  milestones: [{ description: "Tambores", amount: "5", receiver: donor.publicKey() }],
};

test("solo una organización con sello vigente en Stellar puede activar el recaudo", async () => {
  const sealed = fakeDeps({ fetchImpl: sealedAccount(["ORG-1", organization.publicKey()]) });
  const result = await escrow.prepareCampaignEscrow(campaignEscrow, sealed.deps);

  assert.equal(result.signer, organization.publicKey());
  assert.equal(sealed.calls.deploy.signer, organization.publicKey());
  assert.equal(sealed.calls.deploy.roles.approver, foundation.publicKey());
  assert.deepEqual(sealed.calls.deploy.milestones, [{ description: "Tambores", amount: 5, receiver: organization.publicKey() }]);

  const rejected = [
    sealedAccount(),
    sealedAccount(["ORG-1", donor.publicKey()]),
    sealedAccount(["ORG-2", organization.publicKey()]),
  ];
  for (const fetchImpl of rejected) {
    const { calls, deps } = fakeDeps({ fetchImpl });
    await assert.rejects(escrow.prepareCampaignEscrow(campaignEscrow, deps), (error) => error.code === "ESCROW_REJECTED" && /Sello Renova/.test(error.message));
    assert.equal(calls.deploy, undefined);
  }
});

test("no activa un segundo recaudo para la misma campaña", async () => {
  const client = { getEscrowsByRole: async () => [indexedEscrow()] };
  const { calls, deps } = fakeDeps({ client, fetchImpl: sealedAccount(["ORG-1", organization.publicKey()]) });

  await assert.rejects(escrow.prepareCampaignEscrow(campaignEscrow, deps), (error) => error.code === "ESCROW_REJECTED" && /ya tiene un recaudo/.test(error.message));
  assert.equal(calls.deploy, undefined);
});

test("el recaudo de una campaña ignora escrows ajenos con el mismo identificador", async () => {
  const intruder = Keypair.random().publicKey();
  const query = [];
  const candidates = [
    indexedEscrow({ wallet: intruder }),
    indexedEscrow({ fields: { roles: { approver: foundation.publicKey(), releaseSigner: intruder, serviceProvider: organization.publicKey() } } }),
    indexedEscrow({ fields: { milestones: [{ description: "Desvío", amount: 5, receiver: intruder }] } }),
    indexedEscrow({ fields: { engagementId: "OTRA" } }),
  ];
  const client = { getEscrowsByRole: async (input) => { query.push(input); return candidates; } };
  const fetchImpl = sealedAccount(["ORG-1", organization.publicKey()]);
  const input = { campaignId: "REN-001", organizationAddress: organization.publicKey() };

  assert.equal(await escrow.findCampaignEscrow(input, fakeDeps({ client, fetchImpl }).deps), null);
  assert.deepEqual(query[0], { role: "approver", roleAddress: foundation.publicKey(), engagementId: "REN-001" });

  candidates.push(indexedEscrow());
  const found = await escrow.findCampaignEscrow(input, fakeDeps({ client, fetchImpl }).deps);
  assert.equal(found.contractId, CONTRACT);
  assert.equal(found.balance, "3");
  assert.deepEqual(found.verification, { foundationControls: true, organizationSeal: true });
});

test("el listado público solo incluye escrows de organizaciones con sello vigente", async () => {
  const unsealed = Keypair.random().publicKey();
  const client = {
    getEscrowsByRole: async () => [
      indexedEscrow({ fields: { title: "Con sello" } }),
      indexedEscrow({ wallet: unsealed, fields: { title: "Sin sello" } }),
      indexedEscrow({ fields: { title: "Otra liberadora", roles: { approver: foundation.publicKey(), releaseSigner: unsealed, serviceProvider: organization.publicKey() } } }),
    ],
  };
  const list = await escrow.listPublicEscrows(fakeDeps({ client, fetchImpl: sealedAccount(["ORG-1", organization.publicKey()]) }).deps);

  assert.deepEqual(list.map((item) => item.title), ["Con sello"]);
});
