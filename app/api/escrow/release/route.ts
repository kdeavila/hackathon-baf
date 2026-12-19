import { prepareReleaseMilestone } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { MilestoneInput, PreparedTransaction } from "@/lib/trustless/escrow";

/**
 * Prepara la liberación de un hito aprobado. Solo la wallet de la fundación puede firmarla.
 * No cambia nada en Stellar: devuelve la transacción para firmar y enviar con /api/escrow/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<PreparedTransaction>(async (deps) => {
    const input = await readBody<MilestoneInput>(request);
    return prepareReleaseMilestone(input, deps);
  });
}
