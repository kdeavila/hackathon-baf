import { unstable_rethrow } from "next/navigation";
import { EscrowError } from "./errors";
import { loadEscrowDeps } from "./escrow";
import type { EscrowDeps } from "./escrow";
import type { EscrowErrorBody } from "./errors";

/** Lee el cuerpo JSON de una solicitud y exige que sea un objeto. */
export async function readBody<T>(request: Request): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = undefined;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new EscrowError("INVALID_REQUEST", "El cuerpo de la solicitud debe ser un objeto JSON.");
  }
  return body as T;
}

/**
 * Ejecuta una operación y la convierte en respuesta HTTP. Los errores
 * conocidos conservan su código; los inesperados no revelan detalles.
 */
export async function respond<T>(operation: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await operation(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Next usa errores internos para señalar que una ruta es dinámica: no deben convertirse en respuesta.
    unstable_rethrow(error);
    if (error instanceof EscrowError) {
      return Response.json(error.toBody(), { status: error.httpStatus, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Error inesperado en una ruta de integración Stellar:", error instanceof Error ? error.message : error);
    const body: EscrowErrorBody = {
      error: { code: "UPSTREAM_ERROR", message: "Ocurrió un error inesperado al procesar la operación.", retryable: true },
    };
    return Response.json(body, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

/** Igual que `respond`, para operaciones que necesitan la configuración de Trustless Work. */
export function respondWithEscrow<T>(operation: (deps: EscrowDeps) => Promise<T>): Promise<Response> {
  return respond(async () => operation(loadEscrowDeps()));
}
