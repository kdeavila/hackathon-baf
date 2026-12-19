# Plan de trabajo: Renova Bloque Solidario

## Resultado de la entrega

Una aplicación web en la que una fundación habilita una organización, esta presenta una campaña con hitos y una donación de prueba queda en un escrow de Stellar testnet. La fundación revisa evidencia y autoriza la liberación de un hito; la campaña muestra aportes, desembolsos y evidencia autorizada. La demo debe distinguir datos de ejemplo, operaciones reales y funciones pendientes.

Caso de demostración: campaña de $1.000.000 COP para tambores y equipo de sonido, con hitos de $500.000, $250.000 y $250.000. Las cantidades en un activo de prueba son ilustrativas y no representan una tasa de cambio.

## Alcance y prioridades

1. Habilitación administrativa del Sello Renova y control de creación de campañas.
2. Campaña con presupuesto, hitos y evidencia; revisión por la fundación.
3. Escrow real en Stellar testnet: crear, financiar, aprobar y liberar al menos un hito. Evaluar primero Trustless Work Multi-Release contra su documentación vigente y sus requisitos de acceso.
4. Vista de transparencia, enlaces a transacciones, instrucciones de ejecución y video demo.

No construiremos cursos ni convertiremos moneda real. La fundación verifica por fuera los requisitos de formación y de donantes. No hay datos personales en blockchain. Los certificados tributarios oficiales quedan fuera del MVP. No asumir que un archivo privado puede mostrarse públicamente sin autorización.

El sello verificable en Stellar y su revocación, descritos en `documento_funcional.md`, son mejoras si no ponen en riesgo el flujo completo. El sello administrativo es el mínimo acordado. El documento funcional es una propuesta, no prueba de que los endpoints o la integración existan; termina incompleto en la sección 22.2.

## División para trabajar en paralelo

Partir ambos del commit `8a4ec1e` o de un commit posterior compartido. Usar ramas distintas, commits pequeños en español y comunicar cualquier cambio de frontera antes de hacerlo. No reescribir historia compartida ni modificar los archivos del otro sin coordinar. Antes de integrar, compartir el hash y las instrucciones de configuración; probar la integración juntos.

Para la meta colectiva, los commits deben llegar a `main` y subirse durante el periodo oficial. Usar mensajes descriptivos de al menos cuatro palabras, sin repetir, y al menos diez líneas de código real por commit. Por autor y repositorio, cuenta como máximo un commit cada cinco minutos. Los merges y los bots no cuentan; integrar ramas sin squash para conservar autoría e historial. Cada persona debe configurar un correo vinculado a su cuenta de GitHub y verificar la autoría antes de hacer commits. El repositorio debe permanecer público durante el evento. Para desbloquear la donación también se requiere participación con commits propios de al menos el 80 % de los asistentes.

### Keyner y su agente: aplicación y operación

- Dueños de `app/`, `components/`, `lib/domain/`, `lib/supabase/` y las rutas de aplicación que no sean de blockchain.
- Construir vistas y flujo de organización, fundación y donante; campaña, hitos, evidencias y habilitación administrativa.
- Preparar persistencia y control de acceso cuando haya credenciales; nunca confiar solo en controles visuales. La evidencia privada requiere acceso autorizado.
- Conectar las pantallas al adaptador blockchain acordado con Isaac, una vez exista. Hasta entonces marcar claramente cualquier dato simulado.
- Integrar y grabar la demo de extremo a extremo.

### Isaac y su agente: Stellar y escrow

- Dueños de `lib/stellar/`, `lib/trustless/`, `app/api/escrow/`, `app/api/seals/` y `docs/integracion-stellar.md`.
- Validar documentación vigente, acceso a API, wallets, activo de prueba, roles del contrato, múltiples aportes, reglas de liberación parcial y quién firma cada operación. Documentar incompatibilidades antes de diseñar una solución alternativa.
- Implementar y probar en testnet creación de escrow, financiación, aprobación y liberación de un hito. Documentar variables de entorno, preparación de cuentas, hashes de transacción y pasos reproducibles. No incluir secretos en Git.
- Solo si queda tiempo: emisión, verificación y revocación del sello en Stellar. La fundación firma con su wallet; la verificación administrativa sigue siendo necesaria.
- Compartir cuanto antes las firmas reales del adaptador, formato de errores y estados con Keyner. No prometer endpoints ni comportamiento antes de comprobarlos.

### Archivos compartidos

`package.json`, `package-lock.json`, `.env.example`, configuración y README son compartidos: avisar antes de editarlos y resolver conflictos juntos. Cada equipo registra las dependencias y variables nuevas en su documentación hasta integrarlas. No subir `.env.local`, claves ni credenciales.

## Contrato de integración inicial

La aplicación necesita identificar el escrow de cada campaña, consultar su estado y preparar operaciones para crear, financiar, aprobar y liberar. Isaac definirá las firmas concretas una vez confirme Trustless Work; Keyner no debe depender todavía de una API inventada. Las cantidades deben incluir activo y unidades explícitas. Los estados en la interfaz deben reflejar transacciones confirmadas, fallos y operaciones pendientes, sin presentar una acción simulada como movimiento real.

## Entrega y comprobaciones

- Validar que solo la fundación pueda habilitar y aprobar, y que una organización no habilitada no pueda crear campañas en el backend.
- Demostrar al menos una donación y una liberación reales en testnet, con sus transacciones verificables. Indicar las limitaciones si alguna parte no se completa.
- Verificar presupuesto e hitos, acceso a evidencia, errores de wallet y ausencia de datos personales en cadena.
- Ejecutar lint y compilación; documentar configuración y límites conocidos.
- Preparar repositorio y video para la fecha indicada por la organización. Confirmar si la demo presencial tiene requisitos adicionales.

## Decisiones pendientes con la fundación

- ¿Se exige alcanzar toda la meta antes del primer desembolso?
- ¿Quién recibe los fondos: organización, proveedor o fundación?
- ¿Qué evidencia se acepta y cuál puede mostrarse al donante?
- ¿Qué ocurre con campañas fallidas, rechazos y fondos no ejecutados?
- ¿Cómo pasa la donación por la fundación y qué esperan respecto al certificado?
