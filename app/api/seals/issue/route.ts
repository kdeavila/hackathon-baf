import { loadSealDeps, prepareSealIssue } from "@/lib/stellar/seal";
import { readBody, respond } from "@/lib/trustless/http";
import type { PreparedSeal, SealInput } from "@/lib/stellar/seal";

/**
 * Prepara la emisión del Sello Renova en Stellar. Solo la wallet de la fundación puede firmarla.
 * No cambia nada en la red: devuelve la transacción para firmar y enviar con /api/seals/submit.
 */
export async function POST(request: Request): Promise<Response> {
  return respond<PreparedSeal>(async () => {
    const input = await readBody<SealInput>(request);
    return prepareSealIssue(input, loadSealDeps());
  });
}
