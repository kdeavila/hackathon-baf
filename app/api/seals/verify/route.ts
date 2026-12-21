import { loadSealDeps, verifySeal } from "@/lib/stellar/seal";
import { respond } from "@/lib/trustless/http";
import type { SealVerification } from "@/lib/stellar/seal";

/**
 * Verifica en Stellar si el sello de una organización está vigente.
 * Parámetros de consulta: organizationId, organizationAddress, emissionId y,
 * opcional, issuance=1 para incluir la transacción que lo registró.
 */
export async function GET(request: Request): Promise<Response> {
  // Se lee fuera de `respond` para que Next reconozca la ruta como dinámica.
  const query = new URL(request.url).searchParams;
  return respond<SealVerification>(async () => {
    return verifySeal(
      {
        organizationId: query.get("organizationId") ?? "",
        organizationAddress: query.get("organizationAddress") ?? "",
        emissionId: query.get("emissionId") ?? "",
      },
      loadSealDeps(),
      { withIssuance: query.get("issuance") === "1" },
    );
  });
}
