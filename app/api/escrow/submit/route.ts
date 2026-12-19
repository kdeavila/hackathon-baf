import { submitSignedTransaction } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { SubmittedTransaction } from "@/lib/trustless/escrow";

/**
 * Envía a Stellar una transacción de escrow ya firmada por la wallet.
 * Responde "confirmed" solo si la red la registró con éxito.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<SubmittedTransaction>(async (deps) => {
    const input = await readBody<{ signedXdr: string }>(request);
    return submitSignedTransaction(input, deps);
  });
}
