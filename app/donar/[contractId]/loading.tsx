import { Page } from "@/components/ui";

// La página lee el contrato de la URL: este estado se muestra mientras llega.
export default function Loading() {
  return (
    <Page>
      <p role="status" className="text-sm text-muted">
        Consultando el recaudo en Stellar…
      </p>
    </Page>
  );
}
