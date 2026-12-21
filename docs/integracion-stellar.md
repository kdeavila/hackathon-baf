# Integración con Stellar y Trustless Work

Responsable: Isaac. Código en `lib/stellar/`, `lib/trustless/`, `app/api/escrow/` y `app/api/seals/`.

Este documento distingue lo **comprobado** de lo **pendiente**. Nada marcado como pendiente debe mostrarse en la aplicación como un movimiento real.

## Estado

| Parte | Estado |
|---|---|
| Versión, endpoints y esquemas de Trustless Work | Comprobado contra la documentación y el Swagger de testnet |
| Acceso a Horizon, Soroban RPC y Friendbot de testnet | Comprobado desde el equipo de desarrollo |
| Cliente HTTP `lib/trustless/client.ts` | Implementado, con pruebas unitarias (sin red) |
| Adaptador `lib/trustless/escrow.ts` y rutas `/api/escrow/*` | **Comprobados con transacciones reales** contra Trustless Work en testnet |
| Flujo real en testnet (crear, donar, aprobar, liberar) | **Comprobado** (ver "Transacciones comprobadas") |
| Cuentas de prueba, trustlines y USDC de testnet | **Comprobado con transacciones reales** (ver "Transacciones comprobadas") |
| Sello en Stellar (emitir, verificar, revocar) | **Comprobado con transacciones reales** a través de las rutas `/api/seals/*` |
| Pantallas conectadas (sello, activar recaudo, donar, aprobar, liberar) | **Comprobado con transacciones reales** usando el SDK de Varial con una extensión emulada. **Falta probar con la extensión Varial real** |
| Registro de organización con wallet y firma del sello desde el tablero | Implementado; **sin probar con una cuenta de organización real** |

## Cómo funciona en la aplicación

### Wallet: Varial

La wallet del reto es **Varial** (<https://varialwallet.com>), el nombre que tiene la extensión Freighter desde octubre de 2026. Se integra con su SDK oficial, `@stellar/varial-sdk` 7.0.0, en `lib/stellar/wallet.ts`. La aplicación nunca ve claves: Varial muestra cada transacción y la firma. Debe estar en la red **Testnet**.

Si en Varial está activa una cuenta distinta a la que debe firmar, la aplicación lo indica antes de firmar.

### Activo: USDC de prueba

Donaciones, custodia y liberaciones son en **USDC de testnet**. XLM solo paga la comisión de red de cada transacción, que en Stellar es inevitable. Las campañas se definen en pesos; para la demo se usa una **equivalencia ilustrativa de 100.000 COP = 1 USDC de prueba** (`COP_PER_TEST_UNIT` en `lib/stellar/public.ts`). No es una tasa de cambio.

### Roles

| Rol | Puede | No puede |
|---|---|---|
| **Organización** | Registrar su organización con su wallet, ver y verificar su sello, crear campañas, activar su recaudo, subir evidencia | Aprobar o liberar hitos |
| **Fundación** | Habilitar o revocar organizaciones firmando su sello, consultar campañas, revisar evidencias, aprobar y liberar hitos | Crear campañas, registrar organizaciones, subir evidencia |
| **Donante** (sin cuenta) | Ver las campañas con recaudo activo y donar con Varial | Todo lo demás |

La interfaz aplica esta separación y la red la respalda: solo la wallet de la fundación puede firmar un sello, una aprobación o una liberación, y solo una organización con sello vigente puede activar un recaudo.

### Flujo

1. La organización se registra indicando su wallet (`/organizacion`).
2. La fundación la habilita desde `/admin`: firma con Varial el **Sello Renova** en Stellar y luego queda habilitada en la plataforma.
3. La organización ve su sello verificado contra la red en `/organizacion`.
4. La organización crea una campaña (`/campanas/nueva`). Al guardarla se le pide firmar con Varial para **activar el recaudo**: se crea el escrow. El servidor lo rechaza si el sello no está vigente en Stellar.
5. Cualquier persona ve el recaudo en `/campanas` y dona desde `/donar/{contrato}`.
6. La organización sube la evidencia de un hito; la fundación la revisa en `/admin`.
7. En la página de la campaña, la fundación **aprueba el hito** y **libera sus fondos** (dos firmas). La liberación solo se ofrece cuando la evidencia fue aprobada y el contrato tiene saldo para ese hito.

### Sin cambios en la base de datos

El esquema actual no tiene cómo guardar el escrow de una campaña ni un historial de sellos, y no se modificó. En su lugar la red es la fuente de verdad:

- **El recaudo de una campaña se busca en Trustless Work por el identificador de la campaña** (`engagementId`). Solo se acepta el escrow que la fundación controla, cuyo proveedor es la wallet de la organización y cuyos hitos pagan a esa misma wallet.
- **El listado público** son los escrows que la fundación controla y cuya organización tiene sello vigente. Cualquiera puede crear un escrow que nombre a la fundación; por eso se exige el sello.
- **El sello** usa una emisión fija (`SEAL_EMISSION_ID`), porque no hay dónde guardar un historial de emisiones.

Consecuencias que conviene conocer:

- `campaigns.escrow_contract_id` y el estado `released` de `milestones` **no se actualizan**. Lo que muestra la interfaz sobre el recaudo viene de Stellar.
- Las campañas siguen en estado `draft` en la base de datos; el público las ve a través de su recaudo en la red, no de la tabla.
- La wallet de una organización solo puede indicarse al registrarla. **Las organizaciones registradas antes no tienen wallet**: no pueden recibir sello ni activar recaudos hasta registrarse de nuevo.
- Si la fundación revoca un sello, los recaudos de esa organización dejan de aparecer en el listado público y su página deja de aceptar donaciones. Los fondos ya depositados siguen en el contrato.

## Requisitos de acceso

1. **API key de Trustless Work (testnet).** Sin ella la API responde `401`. Solo la puede generar una persona conectando una wallet (por ejemplo Albedo, que no requiere instalación) en <https://dapp.trustlesswork.com> → *Settings* → completar el perfil (el campo *Use Case* es obligatorio) → *API Keys* → *Testnet* → *Request API Key*. Se muestra una sola vez. Guardarla en `.env.local` como `TRUSTLESS_WORK_API_KEY`; nunca en Git ni en el chat.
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
- Una **wallet** (en este proyecto, Varial) guarda la clave de una cuenta Stellar. *Firmar* es autorizar una operación con esa clave. La aplicación nunca ve las claves.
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

Reglas que afectan a la aplicación, **comprobadas en testnet**:

- Varios aportes pueden entrar al mismo escrow (se hicieron dos donaciones).
- La fundación puede aprobar un hito aunque la organización no haya cambiado su estado; reportar evidencia es opcional.
- **Liberación parcial: sí es posible.** Con el escrow financiado solo hasta el monto del primer hito (5 de 10 USDC) se liberó ese hito. No hace falta alcanzar toda la meta antes del primer desembolso; exigirlo sería una regla de la aplicación, no del contrato.
- Cada liberación paga solo el hito aprobado, menos la comisión del protocolo de 0,3 %: por un hito de 5 USDC la organización recibió 4.985.
- No se puede liberar un hito sin aprobar ni liberar dos veces el mismo hito: el contrato lo rechaza.
- Una cuenta sin el rol no puede aprobar: la red rechaza la firma (`tx_bad_auth`).
- El `receiver` debe tener **trustline** de USDC antes de liberar.
- La wallet de la fundación también necesita **trustline de USDC**: Trustless Work la exige al rol `platformAddress` al crear el escrow, aunque la comisión de plataforma sea 0 %.
- Los hitos se numeran **desde cero** en el contrato. En la base de datos `milestones.position` empieza en 1: `milestoneIndex = position - 1`.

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
| `POST /api/escrow/create` | `CampaignEscrowInput` | Organización (debe tener sello vigente) | `prepareCampaignEscrow(input, deps)` |
| `POST /api/escrow/fund` | `{ contractId, donorAddress, amount }` | Donante | `prepareFundEscrow(input, deps)` |
| `POST /api/escrow/evidence` | `{ contractId, milestoneIndex, organizationAddress, evidenceRef, status? }` | Organización | `prepareMilestoneEvidence(input, deps)` |
| `POST /api/escrow/approve` | `{ contractId, milestoneIndex }` | Fundación | `prepareApproveMilestone(input, deps)` |
| `POST /api/escrow/release` | `{ contractId, milestoneIndex }` | Fundación | `prepareReleaseMilestone(input, deps)` |
| `POST /api/escrow/submit` | `{ signedXdr }` | — | `submitSignedTransaction(input, deps)` |
| `GET /api/escrow/{contractId}` | — | — | `getEscrowState(contractId, deps)` |
| `GET /api/escrow` | — | — | `listPublicEscrows(deps)` → `{ escrows }` |
| `GET /api/escrow/campaign/{campaignId}?organizationAddress=` | — | — | `findCampaignEscrow(input, deps)` → `{ escrow }` (o `null`) |
| `GET /api/escrow/transactions/{hash}` | — | — | `findTransaction(hash)` |

`deps` se obtiene con `loadEscrowDeps()`, que lee las variables de entorno del servidor.

`create` responde `ESCROW_REJECTED` si la organización no tiene un sello vigente en Stellar para esa wallet o si la campaña ya tiene un recaudo. `prepareCreateEscrow` sigue disponible como función de bajo nivel, sin esas comprobaciones.

En `approve` y `release` el servidor usa siempre la wallet de la fundación configurada en `RENOVA_FOUNDATION_PUBLIC_KEY`; el navegador no puede indicar otra. Además el contrato rechaza cualquier firma que no sea la de ese rol.

### Tipos

```ts
type CampaignEscrowInput = {
  campaignId: string;            // letras, números, - y _ (máx. 64). Público en la red
  title: string;                 // máx. 120. Público en la red
  description: string;           // máx. 500. Público en la red
  organizationId: string;        // el mismo identificador con el que se emitió su sello
  organizationAddress: string;   // G...: firma la creación y recibe los fondos de cada hito
  milestones: Array<{
    description: string;         // máx. 200. Público en la red
    amount: string;              // "2.5" = 2.5 USDC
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
  description: string;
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
  verification: {
    foundationControls: boolean;       // la fundación es quien aprueba y quien libera
    organizationSeal: boolean | null;  // la organización tiene sello vigente; null si no pudo consultarse
  };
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

- **Las rutas no verifican la sesión del usuario.** La autorización la da la red: `create` exige un sello vigente y la firma de la wallet de la organización; `approve`, `release` y el sello exigen la firma de la fundación; donar es público. Cualquiera puede pedir que se prepare una transacción, pero no sirve sin la firma correcta.
- **La aprobación de evidencia no se comprueba en el servidor.** La interfaz solo ofrece aprobar un hito cuando su evidencia fue aprobada, pero quien tenga la wallet de la fundación puede aprobarlo sin ese paso.
- La evidencia se revisa en la plataforma y **no se registra en el contrato**; la ruta `evidence` existe pero las pantallas no la usan, para no pedir otra firma a la organización.
- `submit` solo reenvía transacciones firmadas que invocan un contrato en testnet.
- Título, descripciones, `campaignId` y `evidenceRef` quedan **públicos y permanentes** en la red. No deben contener datos personales ni rutas de archivos privados; `evidenceRef` debe ser un identificador opaco.
- Cada consulta de estado gasta una o dos solicitudes del límite de 50 por minuto de Trustless Work, compartido por todos los visitantes. No consultar en bucle.
- Tras una operación, el indexador de Trustless Work tarda unos segundos en reflejarla; las pantallas vuelven a consultar varias veces.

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

## Sello Renova en Stellar

Es una mejora sobre el sello administrativo, que sigue siendo el mínimo acordado: la aplicación decide quién está habilitado y este registro permite que cualquiera lo compruebe en la red.

La cuenta de la fundación guarda una entrada de datos por organización (operación `ManageData`):

```text
clave:  RENOVA:<organizationId>
valor:  SHA-256("renova:v1|<organizationId>|<organizationAddress>|<emissionId>")
```

En la red solo quedan el identificador y el hash. Revocar elimina la entrada. No usa Trustless Work ni requiere su API key; solo `RENOVA_FOUNDATION_PUBLIC_KEY`.

| Método y ruta | Entrada | Quién firma | Función en `lib/stellar/seal.ts` |
|---|---|---|---|
| `POST /api/seals/issue` | `{ organizationId, organizationAddress, emissionId }` | Fundación | `prepareSealIssue(input, deps)` |
| `POST /api/seals/revoke` | `{ organizationId }` | Fundación | `prepareSealRevoke(input, deps)` |
| `POST /api/seals/submit` | `{ signedXdr }` | — | `submitSealTransaction(input, deps)` |
| `GET /api/seals/verify?organizationId=&organizationAddress=&emissionId=&issuance=1` | Parámetros de consulta; `issuance` es opcional | — | `verifySeal(input, deps, options)` |

`deps` se obtiene con `loadSealDeps()`. `organizationId` y `emissionId` admiten letras, números, guion y guion bajo, hasta 48 caracteres (un UUID cabe).

```ts
type PreparedSeal = {
  operation: "issue" | "revoke";
  network: "testnet";
  signer: string;       // siempre la wallet de la fundación
  unsignedXdr: string;  // vence a los cinco minutos
  txHash: string;
  dataName: string;     // "RENOVA:<organizationId>"
};

type SubmittedSeal = {
  status: "confirmed" | "pending";
  operation: "issue" | "revoke";
  txHash: string;
  explorerUrl: string;
  ledger?: number;
};

type SealVerification = {
  status: "valid" | "absent" | "mismatch";
  network: "testnet";
  issuer: string;      // cuenta de la fundación consultada
  dataName: string;
  issuerUrl: string;
  issuance?: { txHash: string; issuedAt: string; explorerUrl: string };  // con issuance=1 y sello vigente
};
```

| `status` de verificación | Significado | ¿Puede crear campañas? |
|---|---|---|
| `valid` | Existe la entrada y coincide con la organización, su wallet y la emisión | Sí |
| `absent` | Nunca se emitió o fue revocado | No |
| `mismatch` | Hay un sello para esa organización, pero con otra wallet u otra emisión | No |

Notas:

- Para verificar hacen falta la wallet y el `emissionId` usados al emitir. La aplicación toma la wallet de la organización registrada y usa la emisión fija `SEAL_EMISSION_ID`.
- La organización ve el resultado como un certificado en `/organizacion` (`components/stellar/SealCertificate.tsx`), que consulta la red cada vez que se abre e indica la transacción que registró el sello.
- `submit` solo acepta una transacción con una única operación `RENOVA:*` originada por la cuenta de la fundación. Si firma otra cuenta, la red la rechaza y la ruta responde `ESCROW_REJECTED`.
- Revocar el sello **no** cancela los escrows existentes de la organización.
- Las rutas tampoco verifican la sesión: emitir o revocar solo tiene efecto con la firma de la wallet de la fundación.
- Diferencia con `documento_funcional.md`: su ejemplo consulta `/accounts/{cuenta}/data/{clave}` con `encodeURIComponent`. Horizon no decodifica `%3A`, de modo que esa consulta responde `404` para cualquier clave `RENOVA:...` y todo sello parecería inexistente. La verificación implementada lee las entradas desde `/accounts/{cuenta}`.

Prueba real (con la aplicación en marcha):

```bash
node --use-system-ca scripts/stellar/flujo-sello-testnet.mjs http://localhost:3000
```

El script comprueba, consultando Stellar en cada paso: ausente → emitido y `valid` → `mismatch` con otra wallet → revocación firmada por otra cuenta rechazada → revocado y `absent`.

## Cómo probar el flujo real en testnet

Requisitos: Node 22.12 o superior (probado con Node 24) y `npm install`.

```bash
# 1. Crear y preparar las cuentas de prueba (no necesita la API key)
node --use-system-ca scripts/stellar/preparar-cuentas-testnet.mjs

# 2. Agregar a .env.local la clave de Trustless Work
#    TRUSTLESS_WORK_API_KEY=...

# 3. Levantar la aplicación en otra terminal
#    PowerShell:  $env:NODE_OPTIONS="--use-system-ca"; npm run dev
#    bash:        NODE_OPTIONS=--use-system-ca npm run dev

# 4. Ejecutar el flujo completo contra las rutas de la aplicación
node --use-system-ca scripts/stellar/flujo-escrow-testnet.mjs http://localhost:3000
```

`--use-system-ca` solo hace falta en redes con inspección TLS; en otras redes puede omitirse.

### Qué hace cada script

`preparar-cuentas-testnet.mjs` (se puede repetir; solo hace lo que falte):

1. Genera tres cuentas —fundación, organización y donante— y guarda sus claves secretas en `.env.local` como `STELLAR_TEST_FOUNDATION_SECRET`, `STELLAR_TEST_ORGANIZATION_SECRET` y `STELLAR_TEST_DONOR_SECRET`. Solo imprime las direcciones públicas.
2. Les da XLM de prueba con Friendbot.
3. Abre la trustline de USDC en la fundación, la organización y el donante.
4. Compra 20 USDC de prueba para el donante en el mercado de testnet (no requiere el faucet de Circle).
5. Si no existe, define `RENOVA_FOUNDATION_PUBLIC_KEY` con la cuenta de fundación de prueba.

`flujo-escrow-testnet.mjs` usa las rutas HTTP igual que lo haría el navegador y firma con las cuentas de prueba en lugar de una wallet:

1. Comprueba que una organización sin sello no puede activar un recaudo.
2. La fundación firma el sello de la organización de prueba y esta activa el recaudo: un escrow con tres hitos de 5, 2.5 y 2.5 USDC.
3. Comprueba que la aplicación encuentra el recaudo por el identificador de la campaña, que aparece en el listado público y que no se permite un segundo recaudo para la misma campaña.
4. Intenta aprobar un hito firmando con el donante y exige que la red lo rechace.
5. Hace dos donaciones (3 y 2 USDC).
6. La organización registra una referencia de evidencia; la fundación aprueba el hito 0.
7. Libera el hito 0 con el escrow financiado solo hasta ese hito. Si la red lo rechaza, completa la meta y reintenta, e informa cuál de los dos casos ocurrió.
8. Retira el sello de prueba, para que las campañas de prueba no aparezcan en el listado público.
9. Imprime el estado final, lo que recibió la organización y una tabla con el enlace de cada transacción.

Las claves `STELLAR_TEST_*_SECRET` son exclusivas de testnet, las usa solo este script y la aplicación nunca las lee. No reutilizarlas ni copiarlas a otro lugar.

### Probar desde el navegador

Hace falta la extensión Varial en la red Testnet y tres cuentas, cada una con XLM de prueba (Friendbot):

| Cuenta en Varial | Requisitos |
|---|---|
| Fundación | Su dirección debe ser la de `RENOVA_FOUNDATION_PUBLIC_KEY`. Trustline de USDC |
| Organización | Trustline de USDC, para recibir los fondos |
| Donante | Trustline de USDC y saldo de USDC de testnet |

Para la fundación hay dos opciones: poner en `RENOVA_FOUNDATION_PUBLIC_KEY` la dirección de su cuenta de Varial y reiniciar la aplicación, o importar en Varial la cuenta de fundación de prueba. **Cambiar esa variable cambia el emisor**: los sellos y recaudos anteriores dejan de reconocerse.

Lo comprobado hasta ahora en el navegador usó el SDK real de Varial con una extensión emulada que firmaba con las cuentas de prueba. La extensión real aún no se ha probado.

## Transacciones comprobadas

Todas en Stellar testnet y verificadas en Horizon como exitosas. Testnet se reinicia periódicamente: tras un reinicio estos enlaces dejan de existir y hay que repetir la preparación.

### Preparación de cuentas (19 de diciembre de 2026)

| Paso | Ledger | Transacción |
|---|---|---|
| Trustline USDC de la organización | 6335984 | [48ba04a3239d…](https://stellar.expert/explorer/testnet/tx/48ba04a3239d53a57ac1ea217418571bdcf57b353446c5ef2ba6ddf1a4656313) |
| Trustline USDC del donante | 6335985 | [07986a149b59…](https://stellar.expert/explorer/testnet/tx/07986a149b593bd4fd5378ab06566f1fcda268489223443cd4a151fc09ffe515) |
| Compra de 20 USDC de prueba para el donante | 6335986 | [3f05878ff05a…](https://stellar.expert/explorer/testnet/tx/3f05878ff05a59ad5c4dae813c54c56130d08a159a2cdc523b61e11076c64e93) |

Cuentas de prueba (direcciones públicas):

| Rol | Dirección |
|---|---|
| Fundación | `GB5IUBTCVSYJT2G56EPOBE63FE3THBKSAIN563JOP5EW3B37Q6LIAW43` |
| Organización | `GBKQT7HISTHTT33U2K5Q74PXMHDTAMDUXHF6LUXYRVHD6QKOLSTMO6LU` |
| Donante | `GBZFMXQNGOH27UEAACY6JO3KKURTKEONWYG6GLGPPVM6CUH5T72LZB77` |

### Sello Renova (19 de diciembre de 2026)

Ejecutado con `flujo-sello-testnet.mjs` a través de `/api/seals/*`, con la cuenta de fundación de prueba como emisora y la organización `ORG-DEMO-001`.

| Paso | Ledger | Transacción |
|---|---|---|
| Emitir sello | 6336084 | [22c96baa44db…](https://stellar.expert/explorer/testnet/tx/22c96baa44dba0b4f67ad788a0694d9ad7d792beb0a3a62971d09962e723f718) |
| Revocar sello | 6336085 | [49c03ea7a0d7…](https://stellar.expert/explorer/testnet/tx/49c03ea7a0d779eaf41c524888d74d2316b698d68145c2d91aad8b1c93f360c0) |

Entre ambos pasos la verificación respondió `valid` para la organización, `mismatch` al presentar otra wallet, y la revocación firmada por la cuenta del donante fue rechazada por la red.

### Flujo de escrow (19 de diciembre de 2026)

Ejecutado con `flujo-escrow-testnet.mjs` a través de `/api/escrow/*`. Escrow: [`CDQRXXH7VSIQEGIFIFOWZ5QQ6OYJD5I4U2OFIDQCGQ3VTXPKYYM5OVHL`](https://stellar.expert/explorer/testnet/contract/CDQRXXH7VSIQEGIFIFOWZ5QQ6OYJD5I4U2OFIDQCGQ3VTXPKYYM5OVHL), con hitos de 5, 2.5 y 2.5 USDC de prueba.

| Paso | Firma | Ledger | Transacción |
|---|---|---|---|
| Crear escrow | Fundación | 6336350 | [d4b39abed840…](https://stellar.expert/explorer/testnet/tx/d4b39abed8400e07c8b7899b007c9f2ce4a1e73e4613427691142c9138d5bd74) |
| Donación 1 (3 USDC) | Donante | 6336353 | [27afb0d83d9b…](https://stellar.expert/explorer/testnet/tx/27afb0d83d9bf7ac28acf2485144ad9a80c8e20cdc541e4b5488829b4c317774) |
| Donación 2 (2 USDC) | Donante | 6336355 | [a4e1ea74f614…](https://stellar.expert/explorer/testnet/tx/a4e1ea74f614c99ed060e1c6bfac9c64c4a56412deea76ad5815dcaee41a28db) |
| Evidencia del hito 0 | Organización | 6336357 | [a9c93e7ca38e…](https://stellar.expert/explorer/testnet/tx/a9c93e7ca38eea73fad856c63b4deec19660b409e83a9604471321b5082fb473) |
| Aprobar hito 0 | Fundación | 6336358 | [d794223c84f5…](https://stellar.expert/explorer/testnet/tx/d794223c84f55d5d7b51c5c424af2d0eaaddd58fdfa6b88066caaf609bdfc1aa) |
| Liberar hito 0 | Fundación | 6336360 | [87ac0af7f47e…](https://stellar.expert/explorer/testnet/tx/87ac0af7f47ebfb3d14b48accb56ec42f07bf05d597cf062bbf456be125db4d5) |

Resultado: el saldo del escrow pasó de 5 a 0 USDC, el hito 0 quedó aprobado y liberado, y la organización recibió 4.985 USDC (comprobado en su cuenta en Horizon). Antes de donar, una aprobación firmada con la cuenta del donante fue rechazada por la red. La trustline de USDC de la fundación se abrió en [e722f68627b0…](https://stellar.expert/explorer/testnet/tx/e722f68627b0d0d671e689a8c2d2a68b5af47f260b1be09978a3cb73df623544).

Es una ejecución de prueba con cuentas de prueba. Las pantallas de la aplicación todavía no están conectadas a estas rutas: ninguna campaña de la aplicación tiene aún un escrow real asociado.

### Aplicación conectada (20 de diciembre de 2026)

Recorrido completo por las rutas con el requisito del sello (`flujo-escrow-testnet.mjs`). Escrow [`CDKXDGAI…S7LO`](https://stellar.expert/explorer/testnet/contract/CDKXDGAIV5ZAMEKR2XIKLN7BEO6AZ2AWHOCK7MCUMFJG65WDZT5LS7LO):

| Paso | Firma | Transacción |
|---|---|---|
| Sello de la organización | Fundación | [a5edc515c5b6…](https://stellar.expert/explorer/testnet/tx/a5edc515c5b65808982e28dba33ad96075de498263a0fb15aa4e7f5ccdb39616) |
| Activar recaudo (crear escrow) | Organización | [0a80b753b7fe…](https://stellar.expert/explorer/testnet/tx/0a80b753b7feac435de375026a21f49d274fe178cae3dc3c09b45d5e674df587) |
| Liberar hito 0 | Fundación | [12106a198544…](https://stellar.expert/explorer/testnet/tx/12106a198544fc03612a8280c75e69796295a5ccf9d10a1a4b1ff45ddc212bc0) |

Antes del sello la activación fue rechazada, y un segundo recaudo para la misma campaña también.

El mismo recorrido desde las pantallas, firmando a través del SDK de Varial con una extensión emulada. Escrow [`CDKQA6LE…SLUY`](https://stellar.expert/explorer/testnet/contract/CDKQA6LEARG6NGWLM4QM33UOMQU5JJLLUZ4NNQ65PNNNECP7VIKNSLUY):

| Paso en pantalla | Transacción |
|---|---|
| Activar recaudo con Varial | [4b447453d470…](https://stellar.expert/explorer/testnet/tx/4b447453d47057634d3b80557b753b2f38ba4806a664345119ec87b172874a76) |
| Liberar fondos del hito 1 | [b9a65bd3a2f1…](https://stellar.expert/explorer/testnet/tx/b9a65bd3a2f1910f41e44248f6dbbabc1bf1e98a30e66f0d45c78edfdafc128c) |

También se comprobó en pantalla la donación de 5 USDC, la aprobación del hito, el rechazo al firmar con una cuenta distinta a la esperada y los cuatro estados del certificado del sello. Al terminar se retiró el sello de la organización de prueba ([f08a59d3fb7f…](https://stellar.expert/explorer/testnet/tx/f08a59d3fb7fd39ff0e968726242c67df3a35418f6c8788626db135d394abb1f)), por lo que estos recaudos ya no aparecen en el listado público.

## Pruebas

```bash
node --test "tests/*.test.mjs"
```

`tests/soporte/resolver-ts.mjs` permite a Node cargar módulos de `lib/` que importan otros módulos sin extensión. Estas pruebas no usan la red ni credenciales: comprueban montos, validación de entradas, asignación de roles, traducción de errores y que una transacción solo se informe confirmada cuando Stellar la registra con éxito.
