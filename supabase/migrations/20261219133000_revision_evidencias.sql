-- Evidencias privadas: archivos de hasta 5 MB, sin acceso anónimo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidencias', 'evidencias', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

create policy "upload own evidence files" on storage.objects for insert to authenticated
with check (bucket_id = 'evidencias' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "read authorized evidence files" on storage.objects for select to authenticated
using (bucket_id = 'evidencias' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_foundation_admin())));

create policy "delete unsubmitted evidence files" on storage.objects for delete to authenticated
using (
  bucket_id = 'evidencias' and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.evidence e where e.storage_path = name)
);

create unique index evidence_one_pending_per_milestone
  on public.evidence (milestone_id) where status = 'pending';

create function public.submit_evidence(p_milestone_id uuid, p_storage_path text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_milestone_status text;
  v_id uuid;
begin
  if v_user is null then raise exception 'Se requiere iniciar sesión'; end if;
  select m.status into v_milestone_status
    from public.milestones m
    join public.campaigns c on c.id = m.campaign_id
    join public.organizations o on o.id = c.organization_id
    where m.id = p_milestone_id and o.owner_user_id = v_user and o.status = 'active'
    for update of m;
  if not found then raise exception 'No tienes acceso a este hito'; end if;
  if v_milestone_status <> 'pending' then raise exception 'El hito no acepta nuevas evidencias'; end if;
  if p_storage_path is null or split_part(p_storage_path, '/', 1) <> v_user::text or not exists (
    select 1 from storage.objects where bucket_id = 'evidencias' and name = p_storage_path
  ) then raise exception 'Archivo de evidencia no encontrado'; end if;
  insert into public.evidence (milestone_id, storage_path, submitted_by)
    values (p_milestone_id, p_storage_path, v_user) returning id into v_id;
  update public.milestones set status = 'submitted' where id = p_milestone_id;
  return v_id;
end;
$$;

create function public.review_evidence(p_evidence_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_milestone_id uuid;
  v_status text;
begin
  if auth.uid() is null or not public.is_foundation_admin() then
    raise exception 'Solo la fundación puede revisar evidencias';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida';
  end if;
  select milestone_id, status into v_milestone_id, v_status
    from public.evidence where id = p_evidence_id for update;
  if not found or v_status <> 'pending' then raise exception 'La evidencia ya fue revisada o no existe'; end if;
  update public.evidence set status = p_decision, review_note = nullif(trim(p_note), ''), reviewed_at = now()
    where id = p_evidence_id;
  update public.milestones set status = case when p_decision = 'approved' then 'approved' else 'pending' end
    where id = v_milestone_id and status = 'submitted';
  if not found then raise exception 'El estado del hito cambió'; end if;
end;
$$;

revoke all on function public.submit_evidence(uuid, text) from public;
revoke all on function public.review_evidence(uuid, text, text) from public;
revoke all on function public.submit_evidence(uuid, text) from anon;
revoke all on function public.review_evidence(uuid, text, text) from anon;
grant execute on function public.submit_evidence(uuid, text) to authenticated;
grant execute on function public.review_evidence(uuid, text, text) to authenticated;
