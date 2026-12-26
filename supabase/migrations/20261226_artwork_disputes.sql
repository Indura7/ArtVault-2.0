-- Artwork Order Disputes Schema for ArtVault
-- Workflow:
--   1. Customer opens a dispute within 7 days of order_date -> 'Pending Artist Review'
--   2. Artist handles shipping/dispute & approves/rejects with a reason -> 'Artist Approved' | 'Artist Rejected'
--   3. Admin reviews 'Artist Approved' disputes & approves/rejects reverse order -> 'Reverse Approved' | 'Admin Rejected'
--   4. On 'Reverse Approved', trigger marks public.orders.status = 'Reversed' and re-lists 'Sold' artwork as 'Approved'.
-- Strictly additive: does not modify or delete any existing tables or rows.

create extension if not exists pgcrypto;

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id integer not null references public.orders(order_id) on delete cascade,
  art_id integer not null references public.artwork(art_id) on delete cascade,
  customer_id integer not null references public.customer(customer_id) on delete cascade,
  artist_id integer not null references public.artist(artist_id) on delete cascade,
  reason text not null check (char_length(trim(reason)) > 0),
  status text not null default 'Pending Artist Review' check (
    status in (
      'Pending Artist Review',
      'Artist Approved',
      'Artist Rejected',
      'Reverse Approved',
      'Admin Rejected'
    )
  ),
  artist_response text,
  artist_responded_at timestamptz,
  admin_response text,
  admin_responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint disputes_order_id_unique unique (order_id)
);

create index if not exists idx_disputes_artist_status
  on public.disputes (artist_id, status, created_at desc);

create index if not exists idx_disputes_customer_created
  on public.disputes (customer_id, created_at desc);

create index if not exists idx_disputes_status_created
  on public.disputes (status, created_at desc);

-- Keep updated_at fresh on updates
create or replace function public.handle_dispute_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_dispute_updated_at on public.disputes;
create trigger trg_dispute_updated_at
  before update on public.disputes
  for each row
  execute function public.handle_dispute_updated_at();

-- Enforce 7-day dispute window at the database level
create or replace function public.enforce_dispute_window()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ord_date timestamptz;
  ord_status text;
begin
  select order_date, status
  into ord_date, ord_status
  from public.orders
  where order_id = new.order_id;

  if not found then
    raise exception 'Order % not found.', new.order_id;
  end if;

  if ord_date is null or (now() - ord_date) > interval '7 days' then
    raise exception 'Disputes can only be opened within 7 days of the order date.';
  end if;

  if ord_status = 'Reversed' then
    raise exception 'This order has already been reversed.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_dispute_window on public.disputes;
create trigger trg_enforce_dispute_window
  before insert on public.disputes
  for each row
  execute function public.enforce_dispute_window();

-- When admin approves a reverse order, update orders.status and re-list Sold artwork
create or replace function public.handle_dispute_reverse_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from 'Reverse Approved'
     and new.status = 'Reverse Approved' then
    update public.orders
    set status = 'Reversed'
    where order_id = new.order_id;

    update public.artwork
    set status = 'Approved'
    where art_id = new.art_id
      and status = 'Sold';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_dispute_reverse_order on public.disputes;
create trigger trg_dispute_reverse_order
  after update on public.disputes
  for each row
  execute function public.handle_dispute_reverse_order();

-- Row Level Security (RLS) policies for public.disputes
-- Supabase enables RLS by default on new tables created via SQL Editor in some projects.
alter table public.disputes enable row level security;

drop policy if exists "Customers can view their disputes" on public.disputes;
create policy "Customers can view their disputes"
  on public.disputes
  for select
  using (
    exists (
      select 1 from public.customer c
      where c.customer_id = disputes.customer_id
        and c.auth_id = auth.uid()
    )
    or exists (
      select 1 from public.artist a
      where a.artist_id = disputes.artist_id
        and a.auth_id = auth.uid()
    )
    or exists (
      select 1 from public.profile p
      where p.id = auth.uid()
        and p.role::text = 'admin'
    )
  );

drop policy if exists "Customers can open disputes for their orders" on public.disputes;
create policy "Customers can open disputes for their orders"
  on public.disputes
  for insert
  with check (
    status = 'Pending Artist Review'
    and exists (
      select 1 from public.customer c
      where c.customer_id = disputes.customer_id
        and c.auth_id = auth.uid()
    )
    and exists (
      select 1 from public.orders o
      where o.order_id = disputes.order_id
        and o.customer_id = disputes.customer_id
    )
  );

drop policy if exists "Artists and admins can update disputes" on public.disputes;
create policy "Artists and admins can update disputes"
  on public.disputes
  for update
  using (
    exists (
      select 1 from public.artist a
      where a.artist_id = disputes.artist_id
        and a.auth_id = auth.uid()
    )
    or exists (
      select 1 from public.profile p
      where p.id = auth.uid()
        and p.role::text = 'admin'
    )
  )
  with check (
    (
      exists (
        select 1 from public.artist a
        where a.artist_id = disputes.artist_id
          and a.auth_id = auth.uid()
      )
      and status in ('Artist Approved', 'Artist Rejected')
    )
    or exists (
      select 1 from public.profile p
      where p.id = auth.uid()
        and p.role::text = 'admin'
    )
  );

-- Note: If your /admin panel runs without a Supabase Auth admin session (using the
-- anon key directly like other admin tabs), temporarily run:
--   alter table public.disputes disable row level security;
-- until /admin uses Supabase Auth with public.profile.role = 'admin' or a server
-- API route with SUPABASE_SERVICE_ROLE_KEY.
