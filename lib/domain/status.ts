/** Etiquetas y tonos únicos para los estados que muestra la interfaz. */
export type Tone = "neutral" | "success" | "warning" | "danger";

type StatusInfo = { label: string; tone: Tone };

const organization: Record<string, StatusInfo> = {
  pending: { label: "Pendiente de revisión", tone: "warning" },
  active: { label: "Habilitada", tone: "success" },
  revoked: { label: "Habilitación revocada", tone: "danger" },
};

const campaign: Record<string, StatusInfo> = {
  draft: { label: "Borrador", tone: "neutral" },
  published: { label: "Publicada", tone: "success" },
  closed: { label: "Cerrada", tone: "neutral" },
};

const milestone: Record<string, StatusInfo> = {
  pending: { label: "Pendiente", tone: "neutral" },
  submitted: { label: "En revisión", tone: "warning" },
  approved: { label: "Aprobado", tone: "success" },
  released: { label: "Desembolsado", tone: "success" },
};

const fallback = (status: string): StatusInfo => ({ label: status, tone: "neutral" });

export const organizationStatus = (status: string) => organization[status] ?? fallback(status);
export const campaignStatus = (status: string) => campaign[status] ?? fallback(status);
export const milestoneStatus = (status: string) => milestone[status] ?? fallback(status);

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

/** Monto en pesos colombianos, por ejemplo "$ 1.000.000 COP". */
export const formatCop = (amount: number) => `${cop.format(amount)} COP`;
