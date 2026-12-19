# Base de datos para el MVP

La migración `supabase/migrations/20261219123000_base_renova.sql` prepara organizaciones, administradores de la fundación, campañas, hitos y evidencias en Supabase PostgreSQL. Se ejecutó en el proyecto de prueba.

Las políticas permiten leer campañas publicadas y sus hitos. Cada propietario puede consultar sus organizaciones, campañas y evidencias; los administradores de la fundación también. Las evidencias permanecen privadas. Las escrituras en las tablas pasan por funciones que verifican identidad y rol.

La segunda migración define funciones transaccionales para registrar organizaciones, cambiar su habilitación y crear campañas con hitos. Las funciones comprueban identidad y rol en la base de datos. La revisión de evidencias se incorpora en la tercera migración.

Para instalarla se necesita un proyecto de Supabase, revisar la migración y ejecutarla mediante el procedimiento de migraciones del proyecto. Hay que crear usuarios de prueba y, mediante un procedimiento administrativo confiable, dar de alta un administrador en `foundation_admins`. No se debe exponer la clave de servicio al navegador ni guardarla en Git.

Quedan pendientes pruebas completas con usuarios de distintos roles y la integración con Stellar. Los montos COP de este modelo no representan una conversión al activo de testnet.

## Evidencias y estado remoto

La migración `20261219133000_revision_evidencias.sql` crea el bucket privado `evidencias`, restringido a JPG, PNG y PDF de hasta 5 MB. La organización envía el archivo para un hito propio y la fundación aprueba o rechaza; el rechazo permite volver a enviar. La aprobación administrativa no libera fondos en Stellar. Los enlaces de descarga de la fundación expiran en 60 segundos.

Las dos migraciones iniciales se ejecutaron manualmente desde el editor de Supabase. La migración de evidencias se probó en una transacción revertida y se aplicó mediante `supabase db query`; este método no registra automáticamente las versiones en el historial de migraciones de la CLI. **No ejecutar `supabase db push` hasta conciliar ese historial con el esquema remoto.** Queda pendiente probar con cuentas distintas y archivos reales, incluido el acceso no autorizado y la limpieza de archivos cuyo envío falle.
