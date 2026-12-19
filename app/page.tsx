import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
        Renova · Bloque Solidario
      </p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
        Financiación para iniciativas comunitarias
      </h1>
      <p className="max-w-2xl text-lg text-zinc-600">
        Una plataforma en construcción para conectar organizaciones, donantes y
        la Fundación Reciclando Sonrisas mediante campañas verificables.
      </p>
      <p className="text-sm text-zinc-500">
        Prototipo para Stellar Testnet. Las funciones de donación aún no están disponibles.
      </p>
      <Link href="/campanas/nueva" className="w-fit rounded bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900">
        Explorar ejemplo de campaña
      </Link>
      <Link href="/ingresar" className="w-fit font-semibold text-emerald-800 underline">Ingresar a mi cuenta</Link>
    </main>
  );
}
