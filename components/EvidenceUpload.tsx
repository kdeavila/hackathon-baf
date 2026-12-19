"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

export default function EvidenceUpload({ milestoneId, onSubmitted }: { milestoneId: string; onSubmitted: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) { setMessage("Selecciona un archivo."); return; }
    if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
      setMessage("Usa un archivo JPG, PNG o PDF de hasta 5 MB."); return;
    }
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error("Debes iniciar sesión");
      const extension = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
      const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await client.storage.from("evidencias").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: submitError } = await client.rpc("submit_evidence", { p_milestone_id: milestoneId, p_storage_path: path });
      if (submitError) throw submitError;
      setFile(null);
      setMessage("Evidencia enviada para revisión.");
      onSubmitted();
    } catch {
      setMessage("No pudimos enviar la evidencia. Verifica tu acceso y vuelve a cargar la página antes de reintentar.");
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4">
    <label className="text-sm font-semibold">Evidencia privada (JPG, PNG o PDF, máximo 5 MB)
      <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm font-normal file:mr-3 file:rounded file:border-0 file:bg-emerald-100 file:px-3 file:py-2 file:text-emerald-900" />
    </label>
    <button disabled={busy || !file} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Enviando…" : "Enviar evidencia"}</button>
    {message && <p role="status" className="w-full text-sm text-zinc-700">{message}</p>}
  </form>;
}
