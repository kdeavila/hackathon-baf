import { test } from "node:test";
import assert from "node:assert/strict";
import "./soporte/resolver-ts.mjs";

const { parseAssetAmount, sumAmounts, toStroops, fromApiNumber } = await import("../lib/trustless/amounts.ts");
const { createTrustlessClient } = await import("../lib/trustless/client.ts");
const { EscrowError } = await import("../lib/trustless/errors.ts");

/** Sustituye fetch y registra lo que el cliente habría enviado. */
function fakeFetch(status, body) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  return { calls, fetchImpl };
}

test("los montos conservan siete decimales sin errores de coma flotante", () => {
  assert.equal(parseAssetAmount("2.50", "amount"), "2.5");
  assert.equal(toStroops("0.0000001"), 1n);
  assert.equal(sumAmounts(["5", "2.5", "2.5"]), "10");
  assert.equal(sumAmounts(["0.1", "0.2"]), "0.3");
  assert.equal(fromApiNumber(0.3), "0.3");
});

test("rechaza montos numéricos, nulos, negativos o con más de siete decimales", () => {
  for (const value of [5, "0", "-1", "1.12345678", "1e3", "", null]) {
    assert.throws(
      () => parseAssetAmount(value, "amount"),
      (error) => error instanceof EscrowError && error.code === "INVALID_REQUEST" && error.field === "amount",
    );
  }
});

test("envía la API key y devuelve la transacción sin firmar", async () => {
  const { calls, fetchImpl } = fakeFetch(201, { status: "SUCCESS", unsignedTransaction: "AAAA" });
  const client = createTrustlessClient({ apiKey: "clave-de-prueba", fetchImpl });

  const result = await client.fundEscrow({ contractId: "CABC", signer: "GABC", amount: 5 });

  assert.equal(result.unsignedTransaction, "AAAA");
  assert.equal(calls[0].url, "https://dev.api.trustlesswork.com/escrow/multi-release/fund-escrow");
  assert.equal(calls[0].init.headers["x-api-key"], "clave-de-prueba");
  assert.deepEqual(JSON.parse(calls[0].init.body), { contractId: "CABC", signer: "GABC", amount: 5 });
});

test("consulta varios escrows con parámetros de arreglo", async () => {
  const { calls, fetchImpl } = fakeFetch(200, [{ contractId: "CABC" }]);
  const client = createTrustlessClient({ apiKey: "k", fetchImpl });

  assert.deepEqual(await client.getEscrows(["CABC", "CDEF"]), [{ contractId: "CABC" }]);
  const url = new URL(calls[0].url);
  assert.deepEqual(url.searchParams.getAll("contractIds[]"), ["CABC", "CDEF"]);
  assert.equal(url.searchParams.get("validateOnChain"), "true");
});

test("traduce los rechazos del contrato y conserva el mensaje original", async () => {
  const upstream = "Only the approver can change milestone flag";
  const { fetchImpl } = fakeFetch(500, { status: "FAILED", message: upstream });
  const client = createTrustlessClient({ apiKey: "k", fetchImpl });

  await assert.rejects(client.approveMilestone({ contractId: "C", milestoneIndex: "0", approver: "G" }), (error) => {
    assert.equal(error.code, "ESCROW_REJECTED");
    assert.equal(error.httpStatus, 422);
    assert.equal(error.upstreamMessage, upstream);
    assert.match(error.message, /wallet aprobadora/);
    return true;
  });

  // Trustless Work informa la firma no autorizada con estado 400.
  const badAuth = fakeFetch(400, { message: "Transaction rejected by Stellar: tx_bad_auth" });
  await assert.rejects(createTrustlessClient({ apiKey: "k", fetchImpl: badAuth.fetchImpl }).sendTransaction("AAAA"), (error) => {
    assert.equal(error.code, "ESCROW_REJECTED");
    assert.match(error.message, /wallet autorizada/);
    return true;
  });
});

test("distingue clave rechazada, límite de solicitudes y fallos de red", async () => {
  const cases = [
    [fakeFetch(401, { statusCode: 401, message: "Unauthorized" }).fetchImpl, "UNAUTHORIZED", false],
    [fakeFetch(429, "Too Many Requests").fetchImpl, "RATE_LIMITED", true],
    [fakeFetch(500, { status: "FAILED", message: "An unexpected error occurred" }).fetchImpl, "UPSTREAM_ERROR", true],
    [fakeFetch(201, { status: "SUCCESS" }).fetchImpl, "UPSTREAM_ERROR", true],
    [async () => { throw new TypeError("fetch failed"); }, "NETWORK_ERROR", true],
  ];
  for (const [fetchImpl, code, retryable] of cases) {
    const client = createTrustlessClient({ apiKey: "clave-secreta", fetchImpl });
    await assert.rejects(client.fundEscrow({ contractId: "C", signer: "G", amount: 1 }), (error) => {
      assert.equal(error.code, code);
      assert.equal(error.retryable, retryable);
      assert.ok(!JSON.stringify(error.toBody()).includes("clave-secreta"));
      return true;
    });
  }
});
