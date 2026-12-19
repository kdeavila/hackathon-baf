import { getEscrowState } from "@/lib/trustless/escrow";
import { respondWithEscrow } from "@/lib/trustless/http";
import type { EscrowState } from "@/lib/trustless/escrow";

/** Estado actual del escrow: saldo, hitos aprobados y liberados. */
export async function GET(_request: Request, context: { params: Promise<{ contractId: string }> }): Promise<Response> {
  return respondWithEscrow<EscrowState>(async (deps) => {
    const { contractId } = await context.params;
    return getEscrowState(contractId, deps);
  });
}
