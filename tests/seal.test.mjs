import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import "./soporte/resolver-ts.mjs";

const seal = await import("../lib/stellar/seal.ts");

const foundation = Keypair.random();
const organization = Keypair.random();
const input = { organizationId: "ORG-001", organizationAddress: organization.publicKey(), emissionId: "EMISION-001" };
const expectedHash = createHash("sha256").update(`renova:v1|ORG-001|${organization.publicKey()}|EMISION-001`).digest();

/** Horizon falso: responde según la ruta solicitada. */
function deps(routes) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname;
    requests.push({ path, init });
    const match = Object.entries(routes).find(([prefix]) => path.startsWith(prefix));
    const [status, body] = match ? match[1] : [404, {}];
    return new Response(JSON.stringify(body), { status });
  };
  return { requests, deps: { foundationAddress: foundation.publicKey(), fetchImpl, waitAttempts: 1, waitDelayMs: 0 } };
}

const account = [200, { sequence: "41" }];
const read = (xdr) => TransactionBuilder.fromXDR(xdr, Networks.TESTNET);

function signedXdr(signer, operation) {
  const tx = new TransactionBuilder(new Account(signer.publicKey(), "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  tx.sign(signer);
  return tx.toXDR();
}

test("la emisión registra solo el hash de la declaración bajo RENOVA:<organización>", async () => {
  const prepared = await seal.prepareSealIssue(input, deps({ "/accounts/": account }).deps);
  const tx = read(prepared.unsignedXdr);

  assert.equal(prepared.signer, foundation.publicKey());
  assert.equal(prepared.dataName, "RENOVA:ORG-001");
  assert.equal(tx.source, foundation.publicKey());
  assert.equal(tx.signatures.length, 0);
  assert.deepEqual(tx.operations.map((op) => [op.type, op.name]), [["manageData", "RENOVA:ORG-001"]]);
  assert.ok(Buffer.from(tx.operations[0].value).equals(expectedHash));
  assert.ok(!prepared.unsignedXdr.includes(organization.publicKey()));
});

test("la revocación elimina la entrada de la organización", async () => {
  const prepared = await seal.prepareSealRevoke({ organizationId: "ORG-001" }, deps({ "/accounts/": account }).deps);
  const [operation] = read(prepared.unsignedXdr).operations;

  assert.equal(prepared.operation, "revoke");
  assert.equal(operation.name, "RENOVA:ORG-001");
  assert.ok(!operation.value);
});

test("rechaza identificadores o wallets inválidos e indica el campo", async () => {
  const cases = [
    [{ ...input, organizationId: "org con espacios" }, "organizationId"],
    [{ ...input, organizationId: "x".repeat(49) }, "organizationId"],
    [{ ...input, organizationAddress: "G123" }, "organizationAddress"],
    [{ ...input, emissionId: "" }, "emissionId"],
  ];
  for (const [value, field] of cases) {
    await assert.rejects(seal.prepareSealIssue(value, deps({}).deps), (error) => error.code === "INVALID_REQUEST" && error.field === field);
  }
});

test("la verificación distingue sello vigente, ausente y emitido para otros datos", async () => {
  const path = `/accounts/${foundation.publicKey()}`;
  const stored = [200, { sequence: "41", data: { "RENOVA:ORG-001": expectedHash.toString("base64"), "RENOVA:ORG-002": "AAAA" } }];
  const empty = [200, { sequence: "41", data: {} }];

  const valid = deps({ [path]: stored });
  assert.equal((await seal.verifySeal(input, valid.deps)).status, "valid");
  assert.equal(valid.requests[0].path, path);
  assert.equal((await seal.verifySeal(input, deps({ [path]: empty }).deps)).status, "absent");
  assert.equal((await seal.verifySeal(input, deps({}).deps)).status, "absent");
  assert.equal((await seal.verifySeal({ ...input, organizationAddress: Keypair.random().publicKey() }, deps({ [path]: stored }).deps)).status, "mismatch");
  assert.equal((await seal.verifySeal({ ...input, emissionId: "EMISION-002" }, deps({ [path]: stored }).deps)).status, "mismatch");
});

test("solo envía transacciones de sello firmadas y originadas por la fundación", async () => {
  const issue = Operation.manageData({ name: "RENOVA:ORG-001", value: expectedHash });
  const rejected = [
    signedXdr(Keypair.random(), issue),
    signedXdr(foundation, Operation.manageData({ name: "OTRA:ORG-001", value: "x" })),
    signedXdr(foundation, Operation.bumpSequence({ bumpTo: "99" })),
    "no-es-xdr",
  ];
  for (const xdr of rejected) {
    const { requests, deps: d } = deps({});
    await assert.rejects(seal.submitSealTransaction({ signedXdr: xdr }, d), (error) => error.code === "INVALID_REQUEST");
    assert.equal(requests.length, 0);
  }

  const confirmed = deps({ "/transactions": [200, { successful: true, ledger: 12 }] });
  const result = await seal.submitSealTransaction({ signedXdr: signedXdr(foundation, issue) }, confirmed.deps);
  assert.equal(result.status, "confirmed");
  assert.equal(result.operation, "issue");
  assert.equal(result.ledger, 12);
  assert.equal(confirmed.requests[0].init.method, "POST");
});

test("explica el rechazo cuando firma una wallet distinta a la fundación", async () => {
  const badAuth = [400, { extras: { result_codes: { transaction: "tx_bad_auth" } } }];
  const xdr = signedXdr(foundation, Operation.manageData({ name: "RENOVA:ORG-001", value: null }));

  await assert.rejects(seal.submitSealTransaction({ signedXdr: xdr }, deps({ "/transactions": badAuth }).deps), (error) => {
    assert.equal(error.code, "ESCROW_REJECTED");
    assert.match(error.message, /wallet de la fundación/);
    assert.match(error.upstreamMessage, /tx_bad_auth/);
    return true;
  });
});

test("encuentra la organización sellada a partir de su wallet e informa la transacción de emisión", async () => {
  const account = `/accounts/${foundation.publicKey()}`;
  const stored = [200, { sequence: "41", data: { "RENOVA:ORG-001": expectedHash.toString("base64"), "OTRA:CLAVE": "AAAA" } }];
  const entries = await seal.readSealEntries(deps({ [account]: stored }).deps);

  assert.deepEqual([...entries.keys()], ["RENOVA:ORG-001"]);
  assert.equal(seal.findSealedOrganization(organization.publicKey(), entries, "EMISION-001"), "ORG-001");
  assert.equal(seal.findSealedOrganization(Keypair.random().publicKey(), entries, "EMISION-001"), null);
  assert.equal(seal.findSealedOrganization(organization.publicKey(), entries, "EMISION-002"), null);

  const operations = [200, { _embedded: { records: [
    { type: "payment" },
    { type: "manage_data", name: "RENOVA:ORG-001", value: "aGFzaA==", transaction_hash: "ab".repeat(32), created_at: "2026-12-19T18:13:00Z" },
    { type: "manage_data", name: "RENOVA:ORG-001", value: "", transaction_hash: "cd".repeat(32) },
  ] } }];
  const routes = { [`${account}/operations`]: operations, [account]: stored };
  const verified = await seal.verifySeal(input, deps(routes).deps, { withIssuance: true });
  assert.equal(verified.status, "valid");
  assert.equal(verified.issuance.txHash, "ab".repeat(32));
  assert.equal((await seal.verifySeal(input, deps(routes).deps)).issuance, undefined);
});
