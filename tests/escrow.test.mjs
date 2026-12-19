import { test } from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import "./soporte/resolver-ts.mjs";

const escrow = await import("../lib/trustless/escrow.ts");
const { EscrowError } = await import("../lib/trustless/errors.ts");
const { readSignedTransaction } = await import("../lib/stellar/transactions.ts");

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
    ...overrides.client,
  };
  return { calls, unsigned, deps: { client, foundationAddress: foundation.publicKey(), waitAttempts: 1, waitDelayMs: 0, fetchImpl: overrides.fetchImpl } };
}

const horizon = (status, record = {}) => async () => new Response(JSON.stringify(record), { status });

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
  const state = await escrow.getEscrowState(CONTRACT, fakeDeps({ client }).deps);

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
