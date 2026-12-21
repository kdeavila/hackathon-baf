import type { Tone } from "@/lib/domain/status";

/** Piezas de interfaz compartidas: todas las pantallas se arman con ellas. */

const buttonBase =
  "inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800";

/** Clases para botones y enlaces con aspecto de botón. */
export const button = {
  primary: `${buttonBase} bg-emerald-800 text-white hover:bg-emerald-900`,
  secondary: `${buttonBase} border border-line-strong bg-white text-ink hover:bg-emerald-50`,
  link: "text-sm font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950",
};

/** Clases para campos de texto, áreas de texto y listas. */
export const input = "mt-2 block w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 font-normal text-ink";

const widths = { narrow: "max-w-md", default: "max-w-4xl", wide: "max-w-6xl" };

export function Page({ width = "default", children }: { width?: keyof typeof widths; children: React.ReactNode }) {
  return <main className={`mx-auto w-full ${widths[width]} px-5 py-8 sm:px-8 lg:py-10`}>{children}</main>;
}

export function PageHeader(props: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-5 border-b border-line-strong pb-6">
      <div>
        {props.eyebrow && <p className="text-sm font-semibold text-emerald-800">{props.eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{props.title}</h1>
        {props.description && <p className="mt-2 max-w-2xl text-sm text-muted">{props.description}</p>}
      </div>
      {props.actions && <div className="flex flex-wrap gap-3">{props.actions}</div>}
    </div>
  );
}

export function Card(props: { id?: string; title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={props.id} className="mt-8 scroll-mt-6 rounded-xl border border-line-strong bg-white">
      {props.title && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-6">
          <div>
            <h2 className="text-xl font-bold">{props.title}</h2>
            {props.description && <p className="mt-1 text-sm text-muted">{props.description}</p>}
          </div>
          {props.actions}
        </div>
      )}
      {props.children}
    </section>
  );
}

/** Texto para una tarjeta sin elementos que listar. */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-6 text-sm text-muted">{children}</p>;
}

const tones: Record<Tone, string> = {
  neutral: "bg-zinc-100 text-zinc-700",
  success: "bg-emerald-100 text-emerald-900",
  warning: "bg-amber-100 text-amber-900",
  danger: "bg-red-100 text-red-900",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

const notices = {
  info: "border-line-strong bg-white text-ink",
  warning: "border-amber-300 bg-amber-50 text-amber-950",
  error: "border-red-300 bg-red-50 text-red-950",
};

export function Notice({ tone = "info", children }: { tone?: keyof typeof notices; children: React.ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`mt-5 rounded-lg border p-4 text-sm ${notices[tone]}`}>
      {children}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      {hint && <span className="mt-1 block font-normal text-muted">{hint}</span>}
      {children}
    </label>
  );
}

export function Stat({ label, value, hint }: { label: string; value: number | string; hint: string }) {
  return (
    <div className="bg-white p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}
