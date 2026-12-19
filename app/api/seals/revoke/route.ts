import { loadSealDeps, prepareSealRevoke } from "@/lib/stellar/seal";
import { readBody, respond } from "@/lib/trustless/http";
import type { PreparedSeal } from "@/lib/stellar/seal";

/**
 * Prepara la revocación del Sello Renova. Solo la wallet de la fundación puede firmarla.
 * Revocar no cancela los escrows existentes de la organización.
 */
export async function POST(request: Request): Promise<Response> {
  return respond<PreparedSeal>(async () => {
    const input = await readBody<{ organizationId: string }>(request);
    return prepareSealRevoke(input, loadSealDeps());
  });
}
