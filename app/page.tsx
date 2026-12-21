import Link from "next/link";
import { button, Page } from "@/components/ui";

const steps = [
  { title: "La fundación habilita", text: "Fundación Reciclando Sonrisas revisa cada organización y decide si puede presentar campañas." },
  { title: "La organización propone", text: "Una organización habilitada presenta su campaña con una meta y los hitos en que usará los recursos." },
  { title: "Los hitos se verifican", text: "La organización entrega evidencia de cada hito y la fundación la revisa antes de autorizar un desembolso." },
];

export default function Home() {
  return (
    <Page width="wide">
      <section className="py-8 sm:py-14">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-800">Renova · Bloque Solidario</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">Financiación para iniciativas comunitarias</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Una plataforma en construcción para conectar organizaciones, donantes y la Fundación Reciclando Sonrisas mediante campañas
          verificables.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/campanas/ejemplo" className={button.primary}>
            Explorar ejemplo de campaña
          </Link>
          <Link href="/ingresar" className={button.secondary}>
            Ingresar a mi cuenta
          </Link>
        </div>
        <p className="mt-5 text-sm text-muted">Prototipo para Stellar testnet. Las funciones de donación aún no están disponibles.</p>
      </section>

      <section aria-label="Cómo funciona" className="grid gap-px overflow-hidden rounded-xl border border-line-strong bg-line-strong sm:grid-cols-3">
        {steps.map((step, index) => (
          <div key={step.title} className="bg-white p-6">
            <p className="text-sm font-semibold text-emerald-800">Paso {index + 1}</p>
            <h2 className="mt-2 text-lg font-bold">{step.title}</h2>
            <p className="mt-2 text-sm text-muted">{step.text}</p>
          </div>
        ))}
      </section>
    </Page>
  );
}
