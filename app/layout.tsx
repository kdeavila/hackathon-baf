import { Suspense } from "react";
import type { Metadata } from "next";
import SessionProvider from "@/components/SessionProvider";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Renova · Bloque Solidario",
  description: "Financiación para iniciativas comunitarias",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <SessionProvider>
          <Suspense fallback={<div className="h-[68px] bg-forest" />}>
            <SiteHeader />
          </Suspense>
          <div className="flex-1">{children}</div>
          <footer className="border-t border-line-strong px-5 py-5 text-center text-xs text-muted">
            Fundación Reciclando Sonrisas · Prototipo en Stellar testnet. Los datos y montos son de prueba.
          </footer>
        </SessionProvider>
      </body>
    </html>
  );
}
