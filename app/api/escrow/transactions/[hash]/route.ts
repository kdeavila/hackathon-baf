import { isTransactionHash, transactionUrl } from "@/lib/stellar/network";
import { findTransaction } from "@/lib/stellar/transactions";
import { EscrowError } from "@/lib/trustless/errors";
import { respond } from "@/lib/trustless/http";
import type { TransactionLookup } from "@/lib/stellar/transactions";

type TransactionStatus = TransactionLookup & { txHash: string; explorerUrl: string };

/** Consulta en Stellar si una transacción quedó confirmada, falló o sigue pendiente. */
export async function GET(_request: Request, context: { params: Promise<{ hash: string }> }): Promise<Response> {
  return respond<TransactionStatus>(async () => {
    const { hash } = await context.params;
    if (!isTransactionHash(hash)) {
      throw new EscrowError("INVALID_REQUEST", "El hash debe tener 64 caracteres hexadecimales en minúscula.", { field: "hash" });
    }
    return { ...(await findTransaction(hash)), txHash: hash, explorerUrl: transactionUrl(hash) };
  });
}
