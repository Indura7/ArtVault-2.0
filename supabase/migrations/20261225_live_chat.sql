-- Live Chat Schema for ArtVault (Customer <-> Artist AND Artist <-> Artist)
-- Supports inquiries attached to Artworks and Workshops.
-- Note: customer_id, artist_id, artwork_id, and workshop_id use BIGINT to match
-- Supabase's default int8 primary keys. If any referenced column is INTEGER (int4)
-- in your database, change the corresponding column type below to INTEGER.

create extension if not exists pgcrypto;

-- 1. Conversations table
--    - For customer_artist: customer_id is set, initiator_artist_id is null
--    - For artist_artist:   customer_id is null, initiator_artist_id < artist_id (canonical order)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null default 'customer_artist'
    check (conversation_type in ('customer_artist', 'artist_artist')),
  customer_id bigint references public.customer(customer_id) on delete cascade,
  initiator_artist_id bigint references public.artist(artist_id) on delete cascade,
  artist_id bigint not null references public.artist(artist_id) on delete cascade,
  artwork_id bigint references public.artwork(art_id) on delete set null,
  workshop_id bigint references public.workshop(workshop_id) on delete set null,
  last_message_text text,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_participants_check check (
    (conversation_type = 'customer_artist' and customer_id is not null and initiator_artist_id is null)
    or
    (conversation_type = 'artist_artist' and customer_id is null and initiator_artist_id is not null and initiator_artist_id < artist_id)
  )
);

-- Unique canonical conversation per customer-artist pair
-- (First ensure v1 installs of public.conversations & public.messages are upgraded safely)
alter table public.conversations
  add column if not exists conversation_type text not null default 'customer_artist';

alter table public.conversations
  add column if not exists initiator_artist_id bigint references public.artist(artist_id) on delete cascade;

alter table public.conversations
  add column if not exists workshop_id bigint references public.workshop(workshop_id) on delete set null;

alter table public.conversations
  alter column customer_id drop not null;

alter table public.conversations
  drop constraint if exists conversations_customer_artist_unique;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'conversations_conversation_type_check'
      and conrelid = 'public.conversations'::regclass
  ) then
    alter table public.conversations
      add constraint conversations_conversation_type_check
      check (conversation_type in ('customer_artist', 'artist_artist'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'conversations_participants_check'
      and conrelid = 'public.conversations'::regclass
  ) then
    alter table public.conversations
      add constraint conversations_participants_check check (
        (conversation_type = 'customer_artist' and customer_id is not null and initiator_artist_id is null)
        or
        (conversation_type = 'artist_artist' and customer_id is null and initiator_artist_id is not null and initiator_artist_id < artist_id)
      );
  end if;
end $$;

create unique index if not exists idx_conversations_customer_artist_unique
  on public.conversations (customer_id, artist_id)
  where conversation_type = 'customer_artist';

-- Unique canonical conversation per artist-artist pair (sorted IDs prevent duplicate threads)
create unique index if not exists idx_conversations_artist_artist_unique
  on public.conversations (initiator_artist_id, artist_id)
  where conversation_type = 'artist_artist';

-- 2. Messages table
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_auth_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'artist')),
  content text not null check (char_length(trim(content)) > 0),
  artwork_id bigint references public.artwork(art_id) on delete set null,
  workshop_id bigint references public.workshop(workshop_id) on delete set null,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Ensure v1 installs of public.messages have workshop_id
alter table public.messages
  add column if not exists workshop_id bigint references public.workshop(workshop_id) on delete set null;

-- 3. Helpful indexes for fast inbox & thread queries
create index if not exists idx_conversations_customer_last_msg
  on public.conversations (customer_id, last_message_at desc)
  where customer_id is not null;

create index if not exists idx_conversations_artist_last_msg
  on public.conversations (artist_id, last_message_at desc);

create index if not exists idx_conversations_initiator_artist_last_msg
  on public.conversations (initiator_artist_id, last_message_at desc)
  where initiator_artist_id is not null;

create index if not exists idx_messages_conversation_created_at
  on public.messages (conversation_id, created_at asc);

create index if not exists idx_messages_unread
  on public.messages (conversation_id, is_read)
  where is_read = false;

-- 4. Automatically update conversation preview metadata when a message is inserted
create or replace function public.handle_new_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set
    last_message_text = left(new.content, 200),
    last_message_at = new.created_at,
    updated_at = now(),
    artwork_id = coalesce(new.artwork_id, artwork_id),
    workshop_id = coalesce(new.workshop_id, workshop_id)
  where id = new.conversation_id;

  return new;
end;
$$;

drop trigger if exists trg_on_new_chat_message on public.messages;
create trigger trg_on_new_chat_message
  after insert on public.messages
  for each row
  execute function public.handle_new_chat_message();

-- Refresh conversation preview metadata when a message is deleted
create or replace function public.handle_deleted_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  latest_msg record;
begin
  select content, created_at
  into latest_msg
  from public.messages
  where conversation_id = old.conversation_id
  order by created_at desc
  limit 1;

  if found then
    update public.conversations
    set
      last_message_text = left(latest_msg.content, 200),
      last_message_at = latest_msg.created_at,
      updated_at = now()
    where id = old.conversation_id;
  else
    update public.conversations
    set
      last_message_text = null,
      last_message_at = created_at,
      updated_at = now()
    where id = old.conversation_id;
  end if;

  return old;
end;
$$;

drop trigger if exists trg_on_deleted_chat_message on public.messages;
create trigger trg_on_deleted_chat_message
  after delete on public.messages
  for each row
  execute function public.handle_deleted_chat_message();

-- 5. Row Level Security (RLS)
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Helper: user is a participant in a conversation
-- (customer matches customer_id, OR artist matches artist_id, OR artist matches initiator_artist_id)
drop policy if exists "Participants can view their conversations" on public.conversations;
create policy "Participants can view their conversations"
  on public.conversations
  for select
  using (
    (
      conversations.customer_id is not null
      and exists (
        select 1 from public.customer c
        where c.customer_id = conversations.customer_id
          and c.auth_id = auth.uid()
      )
    )
    or exists (
      select 1 from public.artist a
      where a.artist_id = conversations.artist_id
        and a.auth_id = auth.uid()
    )
    or (
      conversations.initiator_artist_id is not null
      and exists (
        select 1 from public.artist a
        where a.artist_id = conversations.initiator_artist_id
          and a.auth_id = auth.uid()
      )
    )
  );

drop policy if exists "Participants can create conversations" on public.conversations;
create policy "Participants can create conversations"
  on public.conversations
  for insert
  with check (
    (
      conversations.conversation_type = 'customer_artist'
      and conversations.customer_id is not null
      and (
        exists (
          select 1 from public.customer c
          where c.customer_id = conversations.customer_id
            and c.auth_id = auth.uid()
        )
        or exists (
          select 1 from public.artist a
          where a.artist_id = conversations.artist_id
            and a.auth_id = auth.uid()
        )
      )
    )
    or (
      conversations.conversation_type = 'artist_artist'
      and conversations.initiator_artist_id is not null
      and (
        exists (
          select 1 from public.artist a
          where a.artist_id = conversations.initiator_artist_id
            and a.auth_id = auth.uid()
        )
        or exists (
          select 1 from public.artist a
          where a.artist_id = conversations.artist_id
            and a.auth_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "Participants can update their conversations" on public.conversations;
create policy "Participants can update their conversations"
  on public.conversations
  for update
  using (
    (
      conversations.customer_id is not null
      and exists (
        select 1 from public.customer c
        where c.customer_id = conversations.customer_id
          and c.auth_id = auth.uid()
      )
    )
    or exists (
      select 1 from public.artist a
      where a.artist_id = conversations.artist_id
        and a.auth_id = auth.uid()
    )
    or (
      conversations.initiator_artist_id is not null
      and exists (
        select 1 from public.artist a
        where a.artist_id = conversations.initiator_artist_id
          and a.auth_id = auth.uid()
      )
    )
  )
  with check (
    (
      conversations.customer_id is not null
      and exists (
        select 1 from public.customer c
        where c.customer_id = conversations.customer_id
          and c.auth_id = auth.uid()
      )
    )
    or exists (
      select 1 from public.artist a
      where a.artist_id = conversations.artist_id
        and a.auth_id = auth.uid()
    )
    or (
      conversations.initiator_artist_id is not null
      and exists (
        select 1 from public.artist a
        where a.artist_id = conversations.initiator_artist_id
          and a.auth_id = auth.uid()
      )
    )
  );

-- Messages policies
drop policy if exists "Participants can view messages" on public.messages;
create policy "Participants can view messages"
  on public.messages
  for select
  using (
    exists (
      select 1 from public.conversations conv
      where conv.id = messages.conversation_id
        and (
          (
            conv.customer_id is not null
            and exists (
              select 1 from public.customer c
              where c.customer_id = conv.customer_id
                and c.auth_id = auth.uid()
            )
          )
          or exists (
            select 1 from public.artist a
            where a.artist_id = conv.artist_id
              and a.auth_id = auth.uid()
          )
          or (
            conv.initiator_artist_id is not null
            and exists (
              select 1 from public.artist a
              where a.artist_id = conv.initiator_artist_id
                and a.auth_id = auth.uid()
            )
          )
        )
    )
  );

drop policy if exists "Participants can send messages" on public.messages;
create policy "Participants can send messages"
  on public.messages
  for insert
  with check (
    sender_auth_id = auth.uid()
    and (
      (
        sender_role = 'customer'
        and exists (
          select 1 from public.conversations conv
          join public.customer c on c.customer_id = conv.customer_id
          where conv.id = messages.conversation_id
            and conv.conversation_type = 'customer_artist'
            and c.auth_id = auth.uid()
        )
      )
      or (
        sender_role = 'artist'
        and exists (
          select 1 from public.conversations conv
          where conv.id = messages.conversation_id
            and (
              exists (
                select 1 from public.artist a
                where a.artist_id = conv.artist_id
                  and a.auth_id = auth.uid()
              )
              or (
                conv.initiator_artist_id is not null
                and exists (
                  select 1 from public.artist a
                  where a.artist_id = conv.initiator_artist_id
                    and a.auth_id = auth.uid()
                )
              )
            )
        )
      )
    )
  );

drop policy if exists "Recipients can mark messages read" on public.messages;
create policy "Recipients can mark messages read"
  on public.messages
  for update
  using (
    sender_auth_id <> auth.uid()
    and exists (
      select 1 from public.conversations conv
      where conv.id = messages.conversation_id
        and (
          (
            conv.customer_id is not null
            and exists (
              select 1 from public.customer c
              where c.customer_id = conv.customer_id
                and c.auth_id = auth.uid()
            )
          )
          or exists (
            select 1 from public.artist a
            where a.artist_id = conv.artist_id
              and a.auth_id = auth.uid()
          )
          or (
            conv.initiator_artist_id is not null
            and exists (
              select 1 from public.artist a
              where a.artist_id = conv.initiator_artist_id
                and a.auth_id = auth.uid()
            )
          )
        )
    )
  )
  with check (
    sender_auth_id <> auth.uid()
  );

drop policy if exists "Senders can delete their own messages" on public.messages;
create policy "Senders can delete their own messages"
  on public.messages
  for delete
  using (
    sender_auth_id = auth.uid()
  );

-- Ensure Realtime DELETE events include conversation_id for filtered listeners
alter table public.messages replica identity full;

-- 6. Enable Supabase Realtime replication for live chat tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
