"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/SessionProvider";

// Cada rol ve solo lo suyo: la fundación no crea campañas y la organización no administra.
const links = {
  anonymous: [
    { href: "/", label: "Inicio" },
    { href: "/campanas", label: "Campañas activas" },
  ],
  admin: [
    { href: "/admin", label: "Tablero de fundación" },
    { href: "/campanas", label: "Campañas activas" },
  ],
  organization: [
    { href: "/organizacion", label: "Mi organización" },
    { href: "/campanas/nueva", label: "Nueva campaña" },
    { href: "/campanas", label: "Campañas activas" },
  ],
};

/** Cabecera única de la aplicación. La navegación cambia según el rol. */
export default function SiteHeader() {
  const { session, signOut } = useSession();
  const pathname = usePathname();

  const role = session.status !== "ready" ? "anonymous" : session.isAdmin ? "admin" : "organization";
  const roleLabel = { anonymous: "", admin: "Fundación", organization: "Organización" }[role];

  async function leave() {
    await signOut();
    // Carga completa hacia el inicio: descarta datos en memoria y evita que la
    // pantalla privada actual redirija a ingresar.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }

  return (
    <header className="bg-forest text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 sm:px-8">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          renova<span className="text-leaf">.</span>
          <span className="ml-3 hidden text-xs font-normal text-emerald-100 sm:inline">Bloque Solidario</span>
        </Link>
        <nav aria-label="Navegación principal" className="flex flex-wrap gap-1">
          {links[role].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm ${pathname === link.href ? "bg-white/15 font-semibold" : "text-emerald-50 hover:bg-white/10"}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
          {session.status === "ready" && (
            <>
              <span className="rounded-full bg-leaf px-3 py-1 text-xs font-semibold text-forest">{roleLabel}</span>
              <span className="hidden text-emerald-100 md:inline">{session.email}</span>
              <button onClick={() => void leave()} className="rounded-lg border border-white/40 px-3 py-2 font-semibold hover:bg-white/10">
                Cerrar sesión
              </button>
            </>
          )}
          {(session.status === "anonymous" || session.status === "unavailable") && pathname !== "/ingresar" && (
            <Link href="/ingresar" className="rounded-lg bg-white px-4 py-2 font-semibold text-forest hover:bg-emerald-50">
              Ingresar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
