import Link from "next/link";
import { formatCop } from "@/lib/domain/status";
import { Badge, button, Card, Notice, Page, PageHeader } from "@/components/ui";

// Caso de demostración acordado. No proviene de la base de datos ni de Stellar.
const example = {
  title: "Tambores para nuestra comunidad",
  organization: "Organización comunitaria de ejemplo",
  description: "Dotación de tambores y equipo de sonido para una iniciativa cultural comunitaria.",
  target: 1000000,
  milestones: [
    { description: "Compra inicial de tambores", amount: 500000 },
    { description: "Compra de accesorios", amount: 250000 },
    { description: "Compra de equipo de sonido", amount: 250000 },
  ],
};

export default function ExampleCampaignPage() {
  return (
    <Page>
      <PageHeader
        eyebrow={example.organization}
        title={example.title}
        description={example.description}
        actions={<Badge tone="warning">Datos de ejemplo</Badge>}
      />
      <Notice tone="warning">
        Esta campaña es un ejemplo para mostrar cómo se presenta una iniciativa. No es una campaña real: no recibe donaciones ni tiene
        movimientos en Stellar.
      </Notice>

      <Card title="Meta de financiación" description="El total se reparte en hitos que la fundación revisa uno por uno.">
        <p className="p-6 text-3xl font-bold tabular-nums">{formatCop(example.target)}</p>
      </Card>

      <Card title="Hitos y entregables" description="Cada hito corresponde a un desembolso posterior a la revisión de su evidencia.">
        <ol className="divide-y divide-line">
          {example.milestones.map((milestone, index) => (
            <li key={milestone.description} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
              <div>
                <p className="font-semibold">
                  {index + 1}. {milestone.description}
                </p>
                <p className="mt-1 text-sm text-muted">Sin evidencia: el hito no ha iniciado.</p>
              </div>
              <p className="font-semibold tabular-nums">{formatCop(milestone.amount)}</p>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/ingresar" className={button.primary}>
          Ingresar para crear una campaña
        </Link>
        <Link href="/" className={button.secondary}>
          Volver al inicio
        </Link>
      </div>
    </Page>
  );
}
