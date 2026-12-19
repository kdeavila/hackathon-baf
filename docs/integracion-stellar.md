# Integración con Stellar y Trustless Work

Responsable: Isaac. Código en `lib/stellar/`, `lib/trustless/`, `app/api/escrow/` y `app/api/seals/`.

Este documento distingue lo **comprobado** de lo **pendiente**. Nada marcado como pendiente debe mostrarse en la aplicación como un movimiento real.

## Estado

| Parte | Estado |
|---|---|
| Versión, endpoints y esquemas de Trustless Work | Comprobado contra la documentación y el Swagger de testnet |
| Acceso a Horizon, Soroban RPC y Friendbot de testnet | Comprobado desde el equipo de desarrollo |
| Cliente HTTP `lib/trustless/client.ts` | Implementado, con pruebas unitarias (sin red) |
| Adaptador `lib/trustless/escrow.ts` y rutas `/api/escrow/*` | Implementados; validación, errores y consulta a Horizon comprobados. Las llamadas a Trustless Work aún no se han ejecutado con una clave real |
| Flujo real en testnet (crear, donar, aprobar, liberar) | **Bloqueado**: falta la API key de Trustless Work |
| Sello en Stellar | Secundario, sin iniciar |

## Bloqueos

1. **API key de Trustless Work (testnet).** Sin ella la API responde `401`. Solo la puede generar una persona conectando una wallet en <https://dapp.trustlesswork.com> → *Settings* → completar el perfil (el campo *Use Case* es obligatorio) → *API Keys* → *Testnet* → *Request API Key*. Se muestra una sola vez. Guardarla en `.env.local` como `TRUSTLESS_WORK_API_KEY`; nunca en Git ni en el chat.
2. **Red con inspección TLS.** En redes corporativas Node rechaza el certificado (`SELF_SIGNED_CERT_IN_CHAIN`). Solución sin desactivar la verificación: `NODE_OPTIONS=--use-system-ca` (Node 22.15 o superior), que hace que Node confíe en los certificados instalados en Windows.

## Variables de entorno

Van en `.env.local` (ignorado por Git). Ninguna lleva el prefijo `NEXT_PUBLIC_`: solo las lee el servidor.

| Variable | Obligatoria | Contenido |
|---|---|---|
| `TRUSTLESS_WORK_API_KEY` | Sí | Clave V1 de testnet de Trustless Work. **Secreta** |
| `RENOVA_FOUNDATION_PUBLIC_KEY` | Sí | Dirección pública (`G...`) de la wallet de la fundación. No es secreta, pero define quién aprueba y libera |
| `NODE_OPTIONS=--use-system-ca` | Solo en redes con inspección TLS | Se define en la terminal antes de `npm run dev`, no en `.env.local` |

Si falta alguna de las dos primeras, las rutas responden `503` con `CONFIG_MISSING`.

## La idea en palabras sencillas

- Un **escrow** es una cuenta-contrato en Stellar que guarda la donación. Nadie puede sacar el dinero salvo cumpliendo las reglas con las que se creó.
- Una **wallet** (por ejemplo Freighter) guarda la clave de una cuenta Stellar. *Firmar* es autorizar una operación con esa clave. La aplicación nunca ve las claves.
- **Trustless Work** ya tiene el contrato de escrow escrito. Su API no mueve dinero: solo **prepara** la transacción. Quien tiene el rol correcto la firma en su wallet y luego se envía a la red.

Por eso cada operación tiene tres pasos:

```text
1. PREPARAR  nuestro servidor pide la transacción a Trustless Work  → XDR sin firmar
2. FIRMAR    la wallet del rol correspondiente firma en el navegador → XDR firmado
3. ENVIAR    nuestro servidor la envía y confirma el resultado en Stellar
```

## Decisiones verificadas

### Versión: Trustless Work V1, Multi-Release

Trustless Work publica dos APIs cuyas credenciales, rutas y errores **no son intercambiables**:

| | V1 (elegida) | V2 |
|---|---|---|
| Testnet | `https://dev.api.trustlesswork.com` | `https://beta.api.trustlesswork.com` |
| Estado | Estable; es la vía de producción | Beta, solo testnet, sin auditoría externa |
| Roles | Una dirección por rol; pueden repetirse | Listas por rol; `admin` y `disputeResolver` no pueden coincidir con otros roles |
| Errores | Texto libre en inglés | Códigos estables (RFC 9457) |

Se eligió V1 porque es la acordada en `documento_funcional.md`, es estable y permite que una sola wallet de la fundación apruebe y libere, lo que simplifica la demo. La versión queda encapsulada en `lib/trustless/`: cambiar a V2 no modifica las rutas que consume la aplicación.

Límite de la API: 50 solicitudes cada 60 segundos por clave.

### Red y activo

- Red: Stellar **testnet**, protocolo 30. Frase de red: `Test SDF Network ; September 2015`.
- SDK: `@stellar/stellar-sdk` 17.5.0 (requiere Node 22.12 o superior).
- Activo de prueba: **USDC de testnet**, emisor `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. No tiene valor y no representa una tasa COP/USD.

### Roles del escrow

| Rol de Trustless Work | Quién lo ocupa en Renova | Qué firma |
|---|---|---|
| `approver` | Fundación | Aprobar un hito |
| `releaseSigner` | Fundación | Liberar los fondos de un hito aprobado |
| `disputeResolver` | Fundación | Resolver disputas (fuera del MVP) |
| `platformAddress` | Fundación | Nada en el flujo normal; comisión de plataforma en 0 % |
| `serviceProvider` | Organización | Reportar avance y evidencia del hito (opcional) |
| `receiver` de cada hito | Organización (por defecto) | Nada; recibe los fondos |
| Depositante | Cualquier donante | Su propia donación; no adquiere permisos |

Reglas que afectan a la aplicación:

- Varios donantes pueden aportar al mismo escrow.
- La fundación puede aprobar un hito aunque la organización no haya cambiado su estado.
- Cada liberación paga solo el hito aprobado, menos la comisión del protocolo (0,3 % según la documentación).
- El `receiver` debe tener **trustline** de USDC antes de liberar; de lo contrario la liberación falla.
- Los hitos se numeran **desde cero** en el contrato. En la base de datos `milestones.position` empieza en 1: `milestoneIndex = position - 1`.

Pendiente de comprobar en testnet: si liberar el primer hito exige que el escrow tenga toda la meta o solo el monto de ese hito. La documentación es ambigua; se documentará el resultado real.

## Montos

Los montos viajan como **texto decimal en unidades del activo**, con un máximo de siete decimales: `"2.5"` significa 2.5 USDC. Se rechazan números JSON para no perder precisión. Funciones en `lib/trustless/amounts.ts`:

```ts
parseAssetAmount(value: unknown, field: string): string  // valida y normaliza; lanza INVALID_REQUEST
toStroops(amount: string): bigint                        // "2.5" -> 25000000n
fromStroops(stroops: bigint): string                     // 25000000n -> "2.5"
sumAmounts(amounts: string[]): string
```

## Cliente de Trustless Work

`lib/trustless/client.ts`. Solo para código de servidor: usa la API key.

```ts
createTrustlessClient(options: {
  apiKey: string;
  baseUrl?: string;      // por defecto https://dev.api.trustlesswork.com
  timeoutMs?: number;    // por defecto 45000
  fetchImpl?: typeof fetch;
}): TrustlessClient

client.deployMultiRelease(payload: DeployMultiReleasePayload): Promise<UnsignedTransactionResponse>
client.fundEscrow(payload: FundEscrowPayload): Promise<UnsignedTransactionResponse>
client.approveMilestone(payload: ApproveMilestonePayload): Promise<UnsignedTransactionResponse>
client.changeMilestoneStatus(payload: ChangeMilestoneStatusPayload): Promise<UnsignedTransactionResponse>
client.releaseMilestoneFunds(payload: ReleaseMilestoneFundsPayload): Promise<UnsignedTransactionResponse>
client.sendTransaction(signedXdr: string): Promise<SendTransactionResponse>
client.getEscrows(contractIds: string[], validateOnChain?: boolean): Promise<IndexedEscrow[]>
client.getBalances(addresses: string[]): Promise<EscrowBalance[]>
```

| Método | Endpoint de Trustless Work V1 |
|---|---|
| `deployMultiRelease` | `POST /deployer/multi-release` |
| `fundEscrow` | `POST /escrow/multi-release/fund-escrow` |
| `approveMilestone` | `POST /escrow/multi-release/approve-milestone` |
| `changeMilestoneStatus` | `POST /escrow/multi-release/change-milestone-status` |
| `releaseMilestoneFunds` | `POST /escrow/multi-release/release-milestone-funds` |
| `sendTransaction` | `POST /helper/send-transaction` |
| `getEscrows` | `GET /helper/get-escrow-by-contract-ids` |
| `getBalances` | `GET /helper/get-multiple-escrow-balance` |

Los tipos de cada carga están en `lib/trustless/types.ts`.

## Contrato con la aplicación

La aplicación puede usar las rutas HTTP o llamar directamente las funciones de `lib/trustless/escrow.ts` desde código de servidor. Ambas hacen lo mismo y validan igual.

### Flujo de cada operación

```text
navegador  → POST /api/escrow/<operación>     → { unsignedXdr, signer, txHash, ... }
navegador  → la wallet de `signer` firma `unsignedXdr` (red: testnet)
navegador  → POST /api/escrow/submit { signedXdr } → { status, txHash, explorerUrl, ... }
```

Hasta que `submit` responde `confirmed`, **no ha ocurrido nada en Stellar**. Preparar una transacción no es un movimiento.

### Rutas

| Método y ruta | Cuerpo | Quién firma | Función equivalente |
|---|---|---|---|
| `POST /api/escrow/create` | `CreateEscrowInput` | `signer` del cuerpo | `prepareCreateEscrow(input, deps)` |
| `POST /api/escrow/fund` | `{ contractId, donorAddress, amount }` | Donante | `prepareFundEscrow(input, deps)` |
| `POST /api/escrow/evidence` | `{ contractId, milestoneIndex, organizationAddress, evidenceRef, status? }` | Organización | `prepareMilestoneEvidence(input, deps)` |
| `POST /api/escrow/approve` | `{ contractId, milestoneIndex }` | Fundación | `prepareApproveMilestone(input, deps)` |
| `POST /api/escrow/release` | `{ contractId, milestoneIndex }` | Fundación | `prepareReleaseMilestone(input, deps)` |
| `POST /api/escrow/submit` | `{ signedXdr }` | — | `submitSignedTransaction(input, deps)` |
| `GET /api/escrow/{contractId}` | — | — | `getEscrowState(contractId, deps)` |
| `GET /api/escrow/transactions/{hash}` | — | — | `findTransaction(hash)` |

`deps` se obtiene con `loadEscrowDeps()`, que lee las variables de entorno del servidor.

En `approve` y `release` el servidor usa siempre la wallet de la fundación configurada en `RENOVA_FOUNDATION_PUBLIC_KEY`; el navegador no puede indicar otra. Además el contrato rechaza cualquier firma que no sea la de ese rol.

### Tipos

```ts
type CreateEscrowInput = {
  campaignId: string;            // letras, números, - y _ (máx. 64). Público en la red
  title: string;                 // máx. 120. Público en la red
  description: string;           // máx. 500. Público en la red
  organizationAddress: string;   // G...: reporta avances y recibe los fondos por defecto
  signer: string;                // G...: firma y paga la creación
  milestones: Array<{
    description: string;         // máx. 200. Público en la red
    amount: string;              // "2.5" = 2.5 USDC
    receiver?: string;           // G...: si este hito lo recibe otra cuenta
  }>;                            // entre 1 y 50
};

type PreparedTransaction = {
  operation: "create" | "fund" | "evidence" | "approve" | "release";
  network: "testnet";
  signer: string;       // cuenta que debe firmar en su wallet
  unsignedXdr: string;  // lo que se entrega a la wallet
  txHash: string;       // hash que tendrá si se firma sin modificarla
  contractId?: string;  // ausente en "create"
};

type SubmittedTransaction = {
  status: "confirmed" | "pending";
  txHash: string;
  explorerUrl: string;  // enlace verificable en stellar.expert
  ledger?: number;      // solo si está confirmada
  contractId?: string;  // solo al crear: guardar en campaigns.escrow_contract_id
};

type EscrowState = {
  contractId: string;
  network: "testnet";
  asset: { code: string; issuer: string };
  title: string;
  campaignId: string;
  target: string;          // suma de los hitos
  balance: string | null;  // saldo actual del contrato
  released: string;        // suma de los hitos liberados
  roles: { approver: string | null; releaseSigner: string | null; serviceProvider: string | null };
  milestones: Array<{
    index: number;         // desde cero
    description: string;
    amount: string | null;
    status: string;
    evidence: string;
    receiver: string | null;
    approved: boolean;
    released: boolean;
    disputed: boolean;
  }>;
  explorerUrl: string;
};
```

`GET /api/escrow/transactions/{hash}` responde `{ status, txHash, explorerUrl, ledger?, createdAt? }`.

### Estados que la interfaz debe distinguir

| Estado | Origen | Qué mostrar |
|---|---|---|
| Preparada | Respuesta de `create`, `fund`, `approve`, `release` | "Pendiente de firma". No es un movimiento |
| `pending` | `submit` | "Enviada, sin confirmar". Consultar `transactions/{hash}` |
| `confirmed` | `submit` o `transactions/{hash}` | Movimiento real, con enlace `explorerUrl` |
| `failed` | `transactions/{hash}` o error `TRANSACTION_FAILED` | La red la procesó y no tuvo efecto |
| `not_found` | `transactions/{hash}` | La red no conoce ese hash (todavía) |

### Límites conocidos

- **Las rutas aún no verifican la sesión del usuario.** Autorizan por configuración del servidor y por la firma que exige el contrato, pero cualquiera puede pedir que se prepare una transacción. Antes de publicar, la aplicación debe exigir sesión (fundación para `approve` y `release`; organización habilitada para `create`).
- `submit` solo reenvía transacciones firmadas que invocan un contrato en testnet.
- Título, descripciones, `campaignId` y `evidenceRef` quedan **públicos y permanentes** en la red. No deben contener datos personales ni rutas de archivos privados; `evidenceRef` debe ser un identificador opaco.
- Cada consulta de estado gasta dos solicitudes del límite de 50 por minuto. No consultar en bucle.

## Errores

Todas las funciones lanzan `EscrowError` (`lib/trustless/errors.ts`). Las rutas responden con este cuerpo y el estado HTTP indicado:

```json
{
  "error": {
    "code": "ESCROW_REJECTED",
    "message": "Solo la wallet aprobadora del escrow puede aprobar este hito.",
    "retryable": false,
    "upstreamMessage": "Only the approver can change milestone flag"
  }
}
```

| `code` | HTTP | Significado | ¿Reintentar? |
|---|---|---|---|
| `INVALID_REQUEST` | 400 | Datos de entrada inválidos; `field` indica cuál | No |
| `ESCROW_REJECTED` | 422 | El contrato o Trustless Work rechazó la operación por una regla | No |
| `TRANSACTION_FAILED` | 422 | La transacción llegó a Stellar y falló | No |
| `RATE_LIMITED` | 429 | Límite de solicitudes de Trustless Work | Sí, tras un minuto |
| `UNAUTHORIZED` | 502 | La API key del servidor fue rechazada | No |
| `UPSTREAM_ERROR` | 502 | Respuesta inesperada de Trustless Work | Sí |
| `CONFIG_MISSING` | 503 | Falta una variable de entorno en el servidor | No |
| `NETWORK_ERROR` | 504 | No hubo respuesta de Trustless Work | Sí |

`message` está en español y puede mostrarse. `upstreamMessage` es el texto original y sirve para diagnóstico.

## Pruebas

```bash
node --test "tests/*.test.mjs"
```

`tests/soporte/resolver-ts.mjs` permite a Node cargar módulos de `lib/` que importan otros módulos sin extensión. Estas pruebas no usan la red ni credenciales.
