import { loadSealDeps, verifySeal } from "@/lib/stellar/seal";
import { respond } from "@/lib/trustless/http";
import type { SealVerification } from "@/lib/stellar/seal";

/**
 * Verifica en Stellar si el sello de una organización está vigente.
 * Parámetros de consulta: organizationId, organizationAddress, emissionId.
 */
export async function GET(request: Request): Promise<Response> {
  return respond<SealVerification>(async () => {
    const query = new URL(request.url).searchParams;
    return verifySeal(
      {
        organizationId: query.get("organizationId") ?? "",
        organizationAddress: query.get("organizationAddress") ?? "",
        emissionId: query.get("emissionId") ?? "",
      },
      loadSealDeps(),
    );
  });
}
