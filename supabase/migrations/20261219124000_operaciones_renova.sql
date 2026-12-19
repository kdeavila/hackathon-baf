-- Operaciones transaccionales para usuarios autenticados. Las tablas siguen
-- sin políticas de escritura directa; cada operación comprueba su autoridad.

create function public.register_organization(p_name text, p_wallet_address text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Se requiere iniciar sesión';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'El nombre es obligatorio';
  end if;
  insert into public.organizations (name, owner_user_id, wallet_address)
  values (trim(p_name), v_user_id, nullif(trim(p_wallet_address), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.set_organization_status(p_organization_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_foundation_admin() then
    raise exception 'Solo la fundación puede cambiar la habilitación';
  end if;
  if p_status is null or p_status not in ('active', 'revoked') then
    raise exception 'Estado de habilitación inválido';
  end if;
  update public.organizations set status = p_status where id = p_organization_id;
  if not found then
    raise exception 'Organización no encontrada';
  end if;
end;
$$;

-- Los hitos llegan como [{"description": "...", "amount_cop": 500000}].
-- La campaña y sus hitos se crean juntos o no se crea ninguno.
create function public.create_campaign(
  p_organization_id uuid,
  p_title text,
  p_description text,
  p_target_cop bigint,
  p_milestones jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_status text;
  v_campaign_id uuid;
  v_item jsonb;
  v_position integer := 0;
  v_total numeric := 0;
  v_amount bigint;
begin
  if v_user_id is null then
    raise exception 'Se requiere iniciar sesión';
  end if;
  select owner_user_id, status into v_owner, v_status
    from public.organizations where id = p_organization_id for update;
  if not found or v_owner <> v_user_id or v_status <> 'active' then
    raise exception 'La organización no está habilitada o no pertenece al usuario';
  end if;
  if p_title is null or length(trim(p_title)) = 0 or
     p_description is null or length(trim(p_description)) = 0 or
     p_target_cop is null or p_target_cop <= 0 then
    raise exception 'Los datos de la campaña son inválidos';
  end if;
  if p_milestones is null or jsonb_typeof(p_milestones) <> 'array' or jsonb_array_length(p_milestones) = 0 then
    raise exception 'Se requiere al menos un hito';
  end if;

  insert into public.campaigns (organization_id, title, description, target_cop)
  values (p_organization_id, trim(p_title), trim(p_description), p_target_cop)
  returning id into v_campaign_id;

  for v_item in select value from jsonb_array_elements(p_milestones) loop
    if jsonb_typeof(v_item) <> 'object' or
       jsonb_typeof(v_item->'description') is distinct from 'string' or
       length(trim(v_item->>'description')) = 0 or
       jsonb_typeof(v_item->'amount_cop') is distinct from 'number' or
       (v_item->>'amount_cop') !~ '^[0-9]+$' then
      raise exception 'Hito inválido';
    end if;
    v_amount := (v_item->>'amount_cop')::bigint;
    if v_amount <= 0 then
      raise exception 'El monto del hito debe ser positivo';
    end if;
    v_position := v_position + 1;
    v_total := v_total + v_amount;
    insert into public.milestones (campaign_id, position, description, amount_cop)
    values (v_campaign_id, v_position, trim(v_item->>'description'), v_amount);
  end loop;

  if v_total <> p_target_cop then
    raise exception 'La suma de los hitos debe coincidir con la meta';
  end if;
  return v_campaign_id;
end;
$$;

revoke all on function public.register_organization(text, text) from public;
revoke all on function public.set_organization_status(uuid, text) from public;
revoke all on function public.create_campaign(uuid, text, text, bigint, jsonb) from public;
grant execute on function public.register_organization(text, text) to authenticated;
grant execute on function public.set_organization_status(uuid, text) to authenticated;
grant execute on function public.create_campaign(uuid, text, text, bigint, jsonb) to authenticated;
