import { prepareCreateEscrow } from "@/lib/trustless/escrow";
import { readBody, respondWithEscrow } from "@/lib/trustless/http";
import type { CreateEscrowInput, PreparedTransaction } from "@/lib/trustless/escrow";

/**
 * Prepara la transacción que crea el escrow de una campaña. La firma la cuenta indicada en `signer`.
 * No cambia nada en Stellar: devuelve la transacción para firmar y enviar con /api/escrow/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respondWithEscrow<PreparedTransaction>(async (deps) => {
    const input = await readBody<CreateEscrowInput>(request);
    return prepareCreateEscrow(input, deps);
  });
}
