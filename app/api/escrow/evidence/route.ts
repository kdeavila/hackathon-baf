import { prepareMilestoneEvidence } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { EvidenceInput, PreparedTransaction } from "@/lib/trustless/escrow";

/**
 * Prepara el reporte de avance de un hito. Lo firma la wallet de la organización.
 * No cambia nada en Stellar: devuelve la transacción para firmar y enviar con /api/escrow/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<PreparedTransaction>(async (deps) => {
    const input = await readBody<EvidenceInput>(request);
    return prepareMilestoneEvidence(input, deps);
  });
}
