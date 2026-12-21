import { findCampaignEscrow } from "@/lib/trustless/escrow";
import { respondWithEscrow } from "@/lib/trustless/http";
import type { EscrowState } from "@/lib/trustless/escrow";

/**
 * Recaudo de una campaña, buscado en la red por su identificador.
 * Parámetro de consulta: organizationAddress (wallet de la organización dueña).
 */
export async function GET(request: Request, context: { params: Promise<{ campaignId: string }> }): Promise<Response> {
  const organizationAddress = new URL(request.url).searchParams.get("organizationAddress") ?? "";
  return respondWithEscrow<{ escrow: EscrowState | null }>(async (deps) => {
    const { campaignId } = await context.params;
    return { escrow: await findCampaignEscrow({ campaignId, organizationAddress }, deps) };
  });
}
