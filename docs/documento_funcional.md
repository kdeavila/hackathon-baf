
# 🌱 RENOVA — Bloque Solidario

## MVP de financiación comunitaria con Stellar Blockchain

**Proyecto:** Renova · Bloque Solidario  
**Organización:** Fundación Reciclando Sonrisas  
**Hackathon:** QuillaBlocks 2026  
**Blockchain:** Stellar Testnet  
**Estado:** Diseño del MVP  
**Versión:** 1.0

---

# 1. Descripción del proyecto

RENOVA es una plataforma que permite a organizaciones comunitarias
acceder a financiación mediante campañas de donación protegidas
con tecnología blockchain.

La plataforma utiliza Stellar para garantizar la verificabilidad
de las habilitaciones y Trustless Work para administrar donaciones
mediante contratos inteligentes de tipo escrow.

El sistema conecta tres actores principales:

1. Fundación Reciclando Sonrisas.
2. Organizaciones comunitarias.
3. Donantes.

La fundación verifica que las organizaciones cumplen los requisitos
necesarios para recibir financiación.

Una vez aprobadas, reciben un **Sello Renova verificable en Stellar**.

Solamente las organizaciones con un sello vigente pueden crear
campañas de financiación.

Las donaciones se mantienen protegidas mediante contratos escrow
y se liberan progresivamente cuando la fundación aprueba
los hitos establecidos.

---

# 2. Problema que buscamos resolver

Muchas organizaciones comunitarias desarrollan iniciativas
ambientales, culturales y sociales, pero tienen dificultades
para acceder a financiación.

Entre los principales problemas se encuentran:

- Falta de mecanismos verificables de habilitación.
- Dificultad para demostrar confianza ante donantes.
- Poca transparencia sobre el uso de los recursos.
- Ausencia de mecanismos que condicionen los desembolsos.
- Dependencia de procesos administrativos manuales.

RENOVA busca resolver estos problemas mediante una plataforma
que combine verificación institucional y transparencia blockchain.

---

# 3. Objetivo del MVP

Construir una aplicación funcional que permita:

1. Registrar organizaciones comunitarias.
2. Verificar externamente sus requisitos.
3. Emitir un Sello Renova desde un panel administrativo.
4. Registrar el sello en Stellar Testnet.
5. Verificar públicamente su autenticidad y vigencia.
6. Revocar el sello cuando sea necesario.
7. Permitir campañas únicamente a organizaciones habilitadas.
8. Crear campañas con presupuestos e hitos.
9. Recibir donaciones mediante escrow.
10. Registrar evidencias de cumplimiento.
11. Aprobar hitos desde el panel de la fundación.
12. Liberar fondos mediante Trustless Work.
13. Consultar públicamente el estado de las donaciones.

---

# 4. Alcance del MVP

## 4.1 Funcionalidades incluidas

### Organizaciones

- Registro de organizaciones.
- Asociación de una wallet Stellar.
- Consulta del estado de habilitación.
- Visualización del Sello Renova.
- Creación de campañas si el sello está vigente.
- Registro de evidencias.
- Consulta de campañas y desembolsos.

### Fundación

- Panel administrativo.
- Consulta de organizaciones registradas.
- Aprobación de organizaciones.
- Emisión del Sello Renova.
- Revocación del Sello Renova.
- Consulta del historial de habilitaciones.
- Revisión de evidencias.
- Aprobación de hitos.
- Autorización de liberación de fondos.
- Consulta de movimientos financieros.

### Donantes

- Consulta de campañas.
- Consulta del Sello Renova.
- Conexión de wallet.
- Donaciones con activos de prueba.
- Consulta del estado del escrow.
- Consulta de hitos y evidencias públicas autorizadas.
- Consulta de transacciones blockchain.

---

## 4.2 Funcionalidades excluidas

Para mantener el MVP sencillo, NO desarrollaremos:

- Plataforma de capacitación.
- Cursos virtuales.
- Evaluaciones académicas.
- Seguimiento de formación.
- Certificados académicos.
- Conversión real de criptomonedas a pesos colombianos.
- Procesamiento de dinero real.
- Contratos inteligentes propios en Rust.
- Inteligencia artificial para evaluar evidencias.
- Aplicación móvil nativa.
- Certificados tributarios oficiales.

La fundación verificará los requisitos de habilitación
mediante sus procedimientos externos.

La aplicación solamente registrará y permitirá verificar
la decisión de habilitación.

---

# 5. Actores del sistema

## 5.1 Fundación Reciclando Sonrisas

Es la entidad responsable de:

- Verificar organizaciones.
- Emitir el Sello Renova.
- Revocar habilitaciones.
- Revisar evidencias.
- Aprobar hitos.
- Autorizar desembolsos.
- Gestionar los procedimientos de donación.

La fundación tendrá una wallet Stellar oficial.

Esta wallet será utilizada para firmar las operaciones
de emisión y revocación del sello.

---

## 5.2 Organización comunitaria

Es una entidad que busca financiación para desarrollar
un proyecto comunitario.

Puede:

- Registrarse.
- Asociar una wallet.
- Solicitar habilitación.
- Consultar su sello.
- Crear campañas cuando esté habilitada.
- Registrar evidencias.
- Consultar desembolsos.

---

## 5.3 Donante

Es una persona o entidad que desea apoyar una campaña.

Puede:

- Consultar organizaciones habilitadas.
- Verificar el Sello Renova.
- Consultar campañas.
- Realizar donaciones de prueba.
- Consultar el estado de los fondos.
- Verificar transacciones.

La verificación de donantes corresponde a la fundación.

---

# 6. Arquitectura tecnológica

## 6.1 Stack recomendado

| Componente | Tecnología |
|---|---|
| Frontend | Next.js |
| Lenguaje | TypeScript |
| Estilos | Tailwind CSS |
| Backend | Next.js API Routes |
| Autenticación | Supabase Auth |
| Base de datos | Supabase PostgreSQL |
| Archivos | Supabase Storage |
| Blockchain | Stellar Testnet |
| Wallet | Varial Wallet |
| SDK Stellar | @stellar/stellar-sdk |
| Escrow | Trustless Work V1 |
| Contratos inteligentes | Soroban mediante Trustless Work |

---

## 6.2 Arquitectura general

```mermaid
flowchart TD
    A[Organización comunitaria] --> B[Aplicación RENOVA]

    B --> C[Supabase]
    B --> D[Panel Fundación]

    D --> E[Verificación externa]

    E --> F[Emitir Sello Renova]

    F --> G[Stellar Testnet]

    G --> H[Verificación del sello]

    H --> I{¿Sello vigente?}

    I -->|No| J[Campaña bloqueada]

    I -->|Sí| K[Crear campaña]

    K --> L[Trustless Work Escrow]

    M[Donante] --> L

    L --> N[Fondos protegidos]

    O[Organización] --> P[Registrar evidencia]

    P --> Q[Fundación revisa]

    Q --> R{¿Aprueba?}

    R -->|No| S[Solicitar correcciones]

    R -->|Sí| T[Autorizar liberación]

    T --> U[Desembolso por hito]
```

---

# 7. Arquitectura de datos

## 7.1 Información almacenada fuera de blockchain

Supabase almacenará:

- Organizaciones.
- Usuarios.
- Roles.
- Campañas.
- Presupuestos.
- Hitos.
- Evidencias.
- Estados administrativos.
- Historial de operaciones.
- Referencias a transacciones.

Los documentos y fotografías se almacenarán
en un bucket privado.

---

## 7.2 Información registrada en Stellar

Stellar almacenará o permitirá verificar:

- Registro del Sello Renova.
- Estado vigente del sello.
- Transacciones de emisión.
- Transacciones de revocación.
- Contratos escrow.
- Depósitos.
- Aprobaciones registradas por el contrato.
- Liberaciones de fondos.

No se almacenarán datos personales ni información
identificable de menores en blockchain.

---

# 8. Sello Renova

## 8.1 ¿Qué es?

El Sello Renova es una habilitación emitida por
Fundación Reciclando Sonrisas.

Indica que una organización fue verificada
y autorizada para participar en campañas
de financiación dentro de RENOVA.

El sello será verificable mediante Stellar Testnet.

---

## 8.2 Objetivos del sello

El sello debe permitir:

- Identificar a la organización habilitada.
- Identificar a la fundación emisora.
- Verificar su autenticidad.
- Consultar su vigencia.
- Detectar revocaciones.
- Impedir campañas sin habilitación.

---

## 8.3 Implementación blockchain

Para el MVP utilizaremos:

**Stellar ManageData**

ManageData permite registrar información
asociada a una cuenta Stellar.

La cuenta oficial de la fundación será
la emisora de las habilitaciones.

Ejemplo:

```text
Cuenta emisora:
G_FUNDACION

Clave:
RENOVA:ORG-001

Valor:
SHA256(declaracion_habilitacion)
```

La declaración utilizada para calcular el hash será:

```text
renova:v1|ORG-001|WALLET_ORGANIZACION|EMISION-001
```

El hash se registra en Stellar.

La información necesaria para verificarlo
se conserva en la aplicación.

---

# 9. Emisión del Sello Renova

## 9.1 Flujo funcional

1. La organización se registra.
2. Su estado inicial es `PENDING`.
3. La fundación verifica externamente sus requisitos.
4. Un administrador abre el panel.
5. Selecciona la organización.
6. Presiona "Aprobar y emitir Sello Renova".
7. El backend valida los permisos.
8. Se construye una transacción Stellar.
9. La wallet oficial de la fundación firma.
10. Se envía la transacción.
11. Se confirma su ejecución.
12. La organización pasa a estado `ACTIVE`.

---

## 9.2 Estados de habilitación

```typescript
type OrganizationStatus =
  | "PENDING"
  | "ISSUING"
  | "ACTIVE"
  | "REVOCATION_PENDING"
  | "REVOKED";
```

### PENDING

La organización está registrada,
pero todavía no tiene habilitación.

### ISSUING

La emisión del sello está en proceso.

### ACTIVE

La organización tiene un sello vigente.

### REVOCATION_PENDING

La fundación inició la revocación.

Se bloquea la creación de nuevas campañas.

### REVOKED

El sello fue revocado.

La organización no puede crear campañas nuevas.

---

# 10. Código para emitir el sello

Instalar dependencias:

```bash
npm install @stellar/stellar-sdk@^16
```

Ejemplo de construcción de transacción:

```typescript
import { createHash } from "node:crypto";

import {
  Horizon,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

const horizon = new Horizon.Server(
  "https://horizon-testnet.stellar.org"
);

export async function buildSealTransaction(
  foundationWallet: string,
  orgId: string,
  orgWallet: string,
  emissionId: string,
  revoke = false
) {
  const account = await horizon.loadAccount(
    foundationWallet
  );

  const declaration = [
    "renova:v1",
    orgId,
    orgWallet,
    emissionId
  ].join("|");

  const hash = createHash("sha256")
    .update(declaration)
    .digest();

  const transaction = new TransactionBuilder(
    account,
    {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    }
  )
    .addOperation(
      Operation.manageData({
        name: `RENOVA:${orgId}`,
        value: revoke ? null : hash,
      })
    )
    .setTimeout(60)
    .build();

  return transaction.toXDR();
}
```

Esta función construye una transacción sin firmar.

La firma debe realizarse mediante la wallet
autorizada de la fundación.

El backend debe validar previamente
la identidad y los permisos del administrador.

---

# 11. Verificación del Sello Renova

## 11.1 Objetivo

Permitir que cualquier persona compruebe
si una organización tiene una habilitación vigente.

La verificación debe consultar Stellar.

No debe depender únicamente de un campo
almacenado en Supabase.

---

## 11.2 Flujo

1. El usuario abre la página de verificación.
2. El sistema identifica la organización.
3. Obtiene la emisión registrada.
4. Consulta la cuenta oficial de la fundación.
5. Recupera el valor ManageData.
6. Calcula nuevamente el hash.
7. Compara ambos valores.
8. Muestra el resultado.

---

## 11.3 Código de verificación

```typescript
import { createHash } from "node:crypto";

export async function verifyRenovaSeal(
  orgId: string,
  orgWallet: string,
  emissionId: string
): Promise<boolean> {
  const issuer =
    process.env.STELLAR_ISSUER_PUBLIC_KEY!;

  const key = `RENOVA:${orgId}`;

  const url =
    `https://horizon-testnet.stellar.org/accounts/` +
    `${issuer}/data/${encodeURIComponent(key)}`;

  const response = await fetch(url, {
    cache: "no-store",
  });

  if (response.status === 404) {
    return false;
  }

  if (!response.ok) {
    throw new Error(
      "No fue posible consultar Stellar"
    );
  }

  const data = await response.json();

  const declaration = [
    "renova:v1",
    orgId,
    orgWallet,
    emissionId
  ].join("|");

  const expected = createHash("sha256")
    .update(declaration)
    .digest("hex");

  const actual = Buffer
    .from(data.value, "base64")
    .toString("hex");

  return expected === actual;
}
```

---

## 11.4 Resultado visual

### Sello vigente

```text
SELLO RENOVA

Estado: VIGENTE

Organización:
Colectivo Ambiental Renova

Emisor:
Fundación Reciclando Sonrisas

Red:
Stellar Testnet

Verificación:
Exitosa
```

### Sello revocado

```text
SELLO RENOVA

Estado: REVOCADO

Esta organización no tiene
habilitación vigente para crear
nuevas campañas.
```

---

# 12. Revocación del Sello Renova

## 12.1 Objetivo

Permitir que la fundación retire
la habilitación de una organización.

La revocación debe ser verificable
mediante Stellar.

---

## 12.2 Flujo

1. El administrador selecciona una organización.
2. Presiona "Revocar Sello Renova".
3. Confirma la operación.
4. El sistema marca `REVOCATION_PENDING`.
5. Se construye una transacción ManageData.
6. La fundación firma.
7. Se elimina el registro vigente.
8. Se confirma la transacción.
9. El estado cambia a `REVOKED`.
10. Se bloquean nuevas campañas.

---

## 12.3 Operación blockchain

```typescript
Operation.manageData({
  name: `RENOVA:${orgId}`,
  value: null,
});
```

El valor `null` indica que debe eliminarse
la entrada de datos.

La transacción debe ser firmada
por la cuenta autorizada.

---

## 12.4 Consideración importante

Revocar el Sello Renova NO cancela automáticamente
los contratos escrow existentes.

La revocación bloquea nuevas campañas.

Las campañas financiadas previamente
deben gestionarse mediante los procedimientos
de revisión y resolución correspondientes.

---

# 13. Control de creación de campañas

## 13.1 Regla principal

Una organización solamente puede crear campañas
si tiene un Sello Renova vigente.

La validación debe realizarse en el backend.

No es suficiente ocultar el botón
de creación en el frontend.

---

## 13.2 Validaciones

Antes de crear una campaña:

1. Verificar autenticación.
2. Verificar pertenencia a la organización.
3. Consultar la emisión vigente.
4. Comprobar que no existe revocación pendiente.
5. Consultar Stellar.
6. Verificar el hash.
7. Confirmar que la wallet coincide.
8. Crear la campaña.

---

## 13.3 Pseudocódigo

```typescript
async function createCampaign(
  userId: string,
  organizationId: string,
  campaignData: unknown
) {
  const organization =
    await getOrganizationForUser(
      userId,
      organizationId
    );

  if (!organization) {
    throw new Error("No autorizado");
  }

  const seal = await getCurrentSeal(
    organizationId
  );

  if (!seal || seal.status !== "ACTIVE") {
    throw new Error(
      "La organización no está habilitada"
    );
  }

  const valid = await verifyRenovaSeal(
    organization.id,
    organization.wallet_address,
    seal.emission_id
  );

  if (!valid) {
    throw new Error(
      "El Sello Renova no está vigente"
    );
  }

  return await createCampaignSafely(
    organization,
    campaignData
  );
}
```

Las funciones de consulta y creación
son funciones propias del proyecto.

Deben implementarse con Supabase.

La creación debe volver a comprobar
el estado administrativo dentro de
una operación transaccional.

---

# 14. Campañas de financiación

## 14.1 Información de una campaña

Cada campaña tendrá:

- Organización responsable.
- Nombre del proyecto.
- Descripción.
- Meta de financiación.
- Presupuesto.
- Entregables.
- Hitos.
- Estado.
- Identificador del escrow.
- Fondos recibidos.
- Fondos liberados.

---

## 14.2 Ejemplo de campaña

```json
{
  "id": "REN-001",
  "organizationId": "ORG-001",
  "title": "Tambores para nuestra comunidad",
  "description": "Dotación de instrumentos musicales",
  "targetCOP": 1000000,
  "testAmountUSDC": 10,
  "milestones": [
    {
      "description": "Compra inicial de tambores",
      "amountCOP": 500000,
      "testAmountUSDC": 5
    },
    {
      "description": "Compra de accesorios",
      "amountCOP": 250000,
      "testAmountUSDC": 2.5
    },
    {
      "description": "Compra de equipo de sonido",
      "amountCOP": 250000,
      "testAmountUSDC": 2.5
    }
  ]
}
```

Los valores USDC son cantidades ficticias
utilizadas exclusivamente en testnet.

No representan una conversión real COP/USD.

---

# 15. Escrow con Trustless Work

## 15.1 ¿Qué es un escrow?

Un escrow es un mecanismo que mantiene
fondos bajo condiciones previamente definidas.

En RENOVA:

1. El donante aporta fondos.
2. Los fondos quedan protegidos en el contrato.
3. La organización presenta evidencias.
4. La fundación revisa.
5. La fundación aprueba.
6. Se autoriza la liberación correspondiente.

---

## 15.2 Tecnología

Utilizaremos:

**Trustless Work V1 Multi-Release**

Esta modalidad permite definir varios hitos
con importes independientes.

No desarrollaremos un contrato Soroban propio.

---

## 15.3 Endpoints principales

| Operación | Endpoint |
|---|---|
| Crear escrow | `/deployer/multi-release` |
| Financiar escrow | `/escrow/multi-release/fund-escrow` |
| Registrar avance | `/escrow/multi-release/change-milestone-status` |
| Aprobar hito | `/escrow/multi-release/approve-milestone` |
| Liberar fondos | `/escrow/multi-release/release-milestone-funds` |
| Enviar transacción | `/helper/send-transaction` |

Los payloads deben verificarse contra
la documentación de la versión V1 utilizada.

---

# 16. Flujo de donaciones

```mermaid
sequenceDiagram
    participant D as Donante
    participant A as RENOVA
    participant E as Escrow
    participant O as Organización
    participant F as Fundación

    D->>A: Selecciona campaña
    A->>E: Solicita financiación
    D->>E: Firma depósito
    E-->>A: Fondos protegidos

    O->>A: Registra evidencia
    A->>F: Solicita revisión

    F->>A: Aprueba hito
    A->>E: Registra aprobación

    F->>E: Autoriza liberación
    E->>O: Libera fondos del hito
```

---

# 17. Evidencias

## 17.1 Objetivo

Permitir que las organizaciones demuestren
el cumplimiento de los hitos.

---

## 17.2 Información

Cada evidencia tendrá:

- Identificador.
- Campaña.
- Hito.
- Archivo.
- Fecha de registro.
- Estado.
- Resultado de revisión.

---

## 17.3 Estados

```typescript
type EvidenceStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED";
```

---

## 17.4 Almacenamiento

Los archivos se almacenarán en:

**Supabase Storage privado**

No se publicarán documentos personales
directamente en blockchain.

El contrato podrá utilizar referencias
no sensibles a las evidencias.

---

# 18. Modelo de base de datos

## 18.1 organizations

```sql
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_user_id UUID NOT NULL,
  wallet_address TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 18.2 renova_seals

```sql
CREATE TABLE renova_seals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL
    REFERENCES organizations(id),
  emission_id TEXT NOT NULL UNIQUE,
  issuer_wallet TEXT NOT NULL,
  organization_wallet TEXT NOT NULL,
  status TEXT NOT NULL,
  issuance_tx_hash TEXT,
  revocation_tx_hash TEXT,
  issued_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
```

---

## 18.3 campaigns

```sql
CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL
    REFERENCES organizations(id),
  title TEXT NOT NULL,
  description TEXT,
  target_cop NUMERIC NOT NULL,
  test_amount_usdc NUMERIC,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  escrow_contract_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 18.4 milestones

```sql
CREATE TABLE milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL
    REFERENCES campaigns(id),
  description TEXT NOT NULL,
  amount_cop NUMERIC NOT NULL,
  test_amount_usdc NUMERIC,
  position INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
);
```

---

## 18.5 evidences

```sql
CREATE TABLE evidences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID NOT NULL
    REFERENCES milestones(id),
  storage_path TEXT NOT NULL,
  submitted_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewed_at TIMESTAMPTZ
);
```

---

## 18.6 audit_events

```sql
CREATE TABLE audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID
    REFERENCES organizations(id),
  actor_user_id UUID,
  action TEXT NOT NULL,
  tx_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

# 19. Seguridad de la base de datos

Las tablas deben utilizar Row Level Security.

Reglas mínimas:

- Una organización solo puede modificar sus propios datos.
- Solo administradores autorizados pueden emitir sellos.
- Solo administradores autorizados pueden revocar sellos.
- Los donantes no pueden modificar campañas.
- Las evidencias privadas requieren autorización.
- La creación de campañas debe pasar por el backend.
- Las claves administrativas nunca deben exponerse al navegador.

Los ejemplos SQL anteriores definen la estructura,
pero no incluyen todavía las políticas RLS.

Estas políticas son obligatorias antes de publicar
la aplicación.

---

# 20. Estructura del proyecto

```text
renova-solidario/
│
├── app/
│   ├── page.tsx
│   │
│   ├── registro/
│   │   └── page.tsx
│   │
│   ├── organizacion/
│   │   └── page.tsx
│   │
│   ├── verificar/
│   │   └── [id]/
│   │       └── page.tsx
│   │
│   ├── campanas/
│   │   ├── nueva/
│   │   │   └── page.tsx
│   │   │
│   │   └── [id]/
│   │       └── page.tsx
│   │
│   ├── admin/
│   │   ├── organizaciones/
│   │   │   └── page.tsx
│   │   │
│   │   └── hitos/
│   │       └── page.tsx
│   │
│   └── api/
│       ├── organizations/
│       ├── seals/
│       ├── campaigns/
│       └── escrow/
│
├── components/
│   ├── WalletButton.tsx
│   ├── SealBadge.tsx
│   ├── CampaignCard.tsx
│   ├── MilestoneCard.tsx
│   └── AdminOrganizationCard.tsx
│
├── lib/
│   ├── stellar/
│   │   ├── sello.ts
│   │   └── verify.ts
│   │
│   ├── trustless/
│   │   └── escrow.ts
│   │
│   └── supabase/
│       ├── client.ts
│       └── server.ts
│
├── types/
│   ├── organization.ts
│   ├── campaign.ts
│   └── escrow.ts
│
├── .env.local
├── package.json
└── README.md
```

---

# 21. Endpoints de nuestra aplicación

| Método | Endpoint | Función |
|---|---|---|
| POST | `/api/organizations` | Registrar organización |
| GET | `/api/organizations` | Consultar organizaciones |
| POST | `/api/seals/issue` | Preparar emisión |
| POST | `/api/seals/revoke` | Preparar revocación |
| GET | `/api/seals/verify` | Verificar sello |
| POST | `/api/campaigns` | Crear campaña |
| GET | `/api/campaigns` | Consultar campañas |
| POST | `/api/escrow/create` | Preparar escrow |
| POST | `/api/escrow/fund` | Preparar financiación |
| POST | `/api/escrow/evidence` | Registrar evidencia |
| POST | `/api/escrow/approve` | Preparar aprobación |
| POST | `/api/escrow/release` | Preparar liberación |

Estos endpoints son parte de nuestra arquitectura propuesta.

No son endpoints existentes de Stellar.

Debemos implementarlos en Next.js.

---

# 22. Pantallas del MVP

## 22.1 Inicio

Ruta:

```text
/
```

Contenido:

- Presentación de RENOVA.
- Campañas disponibles.
- Organizaciones habilitadas.
- Acceso a registro.
- Acceso a verificación.

---

## 22.2 Registro

Ruta:

```text
/registro
```

