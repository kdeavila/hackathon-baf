import { prepareCampaignEscrow } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { CampaignEscrowInput, PreparedTransaction } from "@/lib/trustless/escrow";

/**
 * Prepara la transacción que activa el recaudo de una campaña. La firma la wallet de la
 * organización, que debe tener un Sello Renova vigente en Stellar.
 * No cambia nada en Stellar: devuelve la transacción para firmar y enviar con /api/escrow/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<PreparedTransaction>(async (deps) => {
    const input = await readBody<CampaignEscrowInput>(request);
    return prepareCampaignEscrow(input, deps);
  });
}
