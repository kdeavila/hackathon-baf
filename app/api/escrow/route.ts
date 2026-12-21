import { connection } from "next/server";
import { listPublicEscrows } from "@/lib/trustless/escrow";
import { respondWithEscrow } from "@/lib/trustless/http";
import type { EscrowState } from "@/lib/trustless/escrow";

/** Recaudos públicos: escrows que controla la fundación y cuya organización tiene sello vigente. */
export async function GET(): Promise<Response> {
  await connection();
  return respondWithEscrow<{ escrows: EscrowState[] }>(async (deps) => ({ escrows: await listPublicEscrows(deps) }));
}
