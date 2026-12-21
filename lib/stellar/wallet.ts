import { getNetwork, isConnected, requestAccess, signTransaction } from "@stellar/varial-sdk";
import { shortAddress, TESTNET_PASSPHRASE } from "./public";

/**
 * Conexión con la wallet Varial (antes Freighter) en el navegador. La
 * aplicación nunca ve las claves: Varial muestra cada transacción y firma.
 */

export class WalletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WalletError";
  }
}

const NOT_INSTALLED = "No encontramos la extensión Varial en este navegador. Instálala desde varialwallet.com, actívala y recarga la página.";

function reason(error: unknown): string {
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "";
}

/** Pide permiso a Varial y devuelve la dirección pública de la cuenta activa. */
export async function connectWallet(): Promise<string> {
  const connection = await isConnected();
  if (!connection.isConnected) throw new WalletError(NOT_INSTALLED);

  const access = await requestAccess();
  if (access.error || !access.address) {
    throw new WalletError(`Varial no compartió la cuenta. Desbloquea la wallet y acepta la conexión. ${reason(access.error)}`.trim());
  }

  const network = await getNetwork();
  if (network.error || network.networkPassphrase !== TESTNET_PASSPHRASE) {
    throw new WalletError("Varial no está en la red de pruebas. Cambia la red a Testnet en la extensión e inténtalo de nuevo.");
  }
  return access.address;
}

/**
 * Firma una transacción de testnet con la cuenta indicada. Falla con un
 * mensaje claro si en Varial está activa otra cuenta.
 */
export async function signWithWallet(unsignedXdr: string, signer: string): Promise<string> {
  const active = await connectWallet();
  if (active !== signer) {
    throw new WalletError(
      `Esta operación debe firmarla la wallet ${shortAddress(signer)}, pero en Varial está activa ${shortAddress(active)}. Cambia de cuenta en la extensión.`,
    );
  }
  const signed = await signTransaction(unsignedXdr, { networkPassphrase: TESTNET_PASSPHRASE, address: signer });
  if (signed.error || !signed.signedTxXdr) {
    throw new WalletError(`La transacción no se firmó en Varial. ${reason(signed.error)}`.trim());
  }
  if (signed.signerAddress && signed.signerAddress !== signer) {
    throw new WalletError(`Varial firmó con ${shortAddress(signed.signerAddress)} y se esperaba ${shortAddress(signer)}.`);
  }
  return signed.signedTxXdr;
}
