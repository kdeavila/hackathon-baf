import { prepareFundEscrow } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { FundEscrowInput, PreparedTransaction } from "@/lib/trustless/escrow";

/**
 * Prepara una donación al escrow. La firma la wallet del donante.
 * No cambia nada en Stellar: devuelve la transacción para firmar y enviar con /api/escrow/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<PreparedTransaction>(async (deps) => {
    const input = await readBody<FundEscrowInput>(request);
    return prepareFundEscrow(input, deps);
  });
}
