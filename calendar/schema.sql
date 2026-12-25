begin;

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_date date not null check (event_date between date '0001-01-01' and date '9999-12-31'),
  title text not null check (char_length(btrim(title)) > 0 and char_length(title) <= 100),
  notes text not null default '' check (char_length(notes) <= 1000),
  important boolean not null default false
);

create index calendar_events_owner_date_idx
  on public.calendar_events (user_id, event_date, id);

alter table public.calendar_events enable row level security;

revoke all on public.calendar_events from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_events to authenticated;

create policy "Calendar owners manage their own events"
  on public.calendar_events
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

commit;
