import { loadSealDeps, submitSealTransaction } from "@/lib/stellar/seal";
import { readBody, respond } from "@/lib/trustless/http";
import type { SubmittedSeal } from "@/lib/stellar/seal";

/**
 * Envía a Stellar una emisión o revocación ya firmada por la fundación.
 * Responde "confirmed" solo si la red la registró con éxito.
 */
export async function POST(request: Request): Promise<Response> {
  return respond<SubmittedSeal>(async () => {
    const input = await readBody<{ signedXdr: string }>(request);
    return submitSealTransaction(input, loadSealDeps());
  });
}
