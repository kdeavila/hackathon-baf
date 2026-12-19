-- Modelo inicial. Las escrituras permanecen cerradas hasta implementar
-- operaciones autorizadas en el servidor.
create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  owner_user_id uuid not null references auth.users(id),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  wallet_address text,
  created_at timestamptz not null default now()
);

create table public.foundation_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- La función solo consulta la tabla protegida y no recibe el usuario como argumento.
create function public.is_foundation_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.foundation_admins where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_foundation_admin() from public;
grant execute on function public.is_foundation_admin() to authenticated;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  title text not null check (length(trim(title)) > 0),
  description text not null check (length(trim(description)) > 0),
  target_cop bigint not null check (target_cop > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  escrow_contract_id text,
  created_at timestamptz not null default now()
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  position integer not null check (position > 0),
  description text not null check (length(trim(description)) > 0),
  amount_cop bigint not null check (amount_cop > 0),
  status text not null default 'pending' check (status in ('pending', 'submitted', 'approved', 'released')),
  unique (campaign_id, position)
);

create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  milestone_id uuid not null references public.milestones(id),
  storage_path text not null check (length(trim(storage_path)) > 0),
  submitted_by uuid not null references auth.users(id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table public.organizations enable row level security;
alter table public.foundation_admins enable row level security;
alter table public.campaigns enable row level security;
alter table public.milestones enable row level security;
alter table public.evidence enable row level security;

create policy "owners and foundation can read organizations"
  on public.organizations for select to authenticated
  using (owner_user_id = (select auth.uid()) or (select public.is_foundation_admin()));

create policy "admins can see own membership"
  on public.foundation_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy "published campaigns are visible"
  on public.campaigns for select to anon, authenticated
  using (status = 'published');

create policy "owners and foundation can read campaigns"
  on public.campaigns for select to authenticated
  using (
    (select public.is_foundation_admin()) or exists (
      select 1 from public.organizations o
      where o.id = organization_id and o.owner_user_id = (select auth.uid())
    )
  );

-- Campaign RLS controls which milestones are visible.
create policy "visible campaign milestones can be read"
  on public.milestones for select to anon, authenticated
  using (exists (select 1 from public.campaigns c where c.id = campaign_id));

-- Evidence is private even when its campaign is published.
create policy "owners and foundation can read evidence"
  on public.evidence for select to authenticated
  using (
    (select public.is_foundation_admin()) or exists (
      select 1 from public.milestones m
      join public.campaigns c on c.id = m.campaign_id
      join public.organizations o on o.id = c.organization_id
      where m.id = milestone_id and o.owner_user_id = (select auth.uid())
    )
  );
