-- Workshop Enrollment Upgrade for ArtVault
-- Strictly additive: adds participant/status/cancellation columns to existing
-- public.customer_workshop and keeps workshop.seats_left in sync automatically.

alter table public.customer_workshop
  add column if not exists attendee_name text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists requirements text,
  add column if not exists status text not null default 'Confirmed',
  add column if not exists cancellation_reason text,
  add column if not exists cancelled_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'customer_workshop_status_check'
      and conrelid = 'public.customer_workshop'::regclass
  ) then
    alter table public.customer_workshop
      add constraint customer_workshop_status_check
      check (status in ('Confirmed', 'Cancelled'));
  end if;
end $$;

create index if not exists idx_customer_workshop_customer_status
  on public.customer_workshop (customer_id, status);

create index if not exists idx_customer_workshop_workshop_status
  on public.customer_workshop (workshop_id, status);

-- Keep public.workshop.seats_left accurate on enroll / cancel / re-enroll / delete
create or replace function public.handle_workshop_enrollment_seats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'Confirmed' then
      update public.workshop
      set seats_left = greatest(coalesce(seats_left, 0) - 1, 0)
      where workshop_id = new.workshop_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status = 'Confirmed' and new.status = 'Cancelled' then
      update public.workshop
      set seats_left = coalesce(seats_left, 0) + 1
      where workshop_id = new.workshop_id;
    elsif old.status = 'Cancelled' and new.status = 'Confirmed' then
      update public.workshop
      set seats_left = greatest(coalesce(seats_left, 0) - 1, 0)
      where workshop_id = new.workshop_id;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status = 'Confirmed' then
      update public.workshop
      set seats_left = coalesce(seats_left, 0) + 1
      where workshop_id = old.workshop_id;
    end if;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_workshop_enrollment_seats on public.customer_workshop;
create trigger trg_workshop_enrollment_seats
  after insert or update or delete on public.customer_workshop
  for each row
  execute function public.handle_workshop_enrollment_seats();
