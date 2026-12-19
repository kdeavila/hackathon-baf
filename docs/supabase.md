# Base de datos para el MVP

La migración `supabase/migrations/20261219123000_base_renova.sql` prepara organizaciones, administradores de la fundación, campañas, hitos y evidencias en Supabase PostgreSQL. Aún no se ha ejecutado en un proyecto real.

Las políticas permiten leer campañas publicadas y sus hitos. Cada propietario puede consultar sus organizaciones, campañas y evidencias; los administradores de la fundación también. Las evidencias permanecen privadas. Ninguna política permite escrituras desde clientes: el registro, la habilitación, la creación de campañas y la revisión requieren operaciones autorizadas que todavía debemos implementar y probar.

La segunda migración propone funciones transaccionales para registrar organizaciones, cambiar su habilitación y crear campañas con hitos. Las funciones comprueban identidad y rol en la base de datos. Ambas migraciones necesitan ejecutarse y probarse juntas con usuarios de prueba antes de conectar la aplicación; la revisión de evidencias todavía no está implementada.

Para instalarla se necesita un proyecto de Supabase, revisar la migración y ejecutarla mediante el procedimiento de migraciones del proyecto. Hay que crear usuarios de prueba y, mediante un procedimiento administrativo confiable, dar de alta un administrador en `foundation_admins`. No se debe exponer la clave de servicio al navegador ni guardarla en Git.

Pendiente antes de conectar pantallas: configurar Auth, un bucket privado con políticas para evidencias, funciones del servidor que verifiquen roles y pertenencia, validación transaccional de suma de hitos y pruebas con usuarios de distintos roles. Los montos COP de este modelo no representan una conversión al activo de testnet.
