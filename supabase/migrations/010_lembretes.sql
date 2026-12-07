-- Lembretes das metas por notificação (dez/2026)
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

create table if not exists public.goal_reminders (
  goal_id uuid primary key references public.goals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at time not null,
  until time,
  every_min int not null default 60 check (every_min between 15 and 720),
  tz text not null default 'America/Sao_Paulo',
  last_sent_at timestamptz
);
create index if not exists goal_reminders_user on public.goal_reminders (user_id);

create table if not exists public.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.goal_reminders enable row level security;
alter table public.push_keys enable row level security;

drop policy if exists "meus aparelhos" on public.push_subscriptions;
create policy "meus aparelhos" on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "meus lembretes" on public.goal_reminders;
create policy "meus lembretes" on public.goal_reminders for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from goals where goals.id = goal_id and goals.user_id = auth.uid()));

create or replace function public.vapid_public_key()
returns text language sql security definer stable set search_path = public as $$
  select public_key from push_keys where id = 1;
$$;
