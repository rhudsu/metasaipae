-- Atualização: regras extras do grupo, passar o grupo adiante e invalidar dias
alter table public.groups add column if not exists allow_yesterday boolean not null default true;
alter table public.groups add column if not exists ranking_all_goals boolean not null default true;

create or replace function public.can_log_day(g uuid, d date)
returns boolean language sql security definer stable set search_path = public as $$
  select d <= current_date + 1
  and not exists (
    select 1 from goals gl
    join group_goals gg on gg.id = gl.group_goal_id
    join groups gr on gr.id = gg.group_id
    where gl.id = g and not gr.allow_backfill
      and d < current_date - (case when gr.allow_yesterday then 1 else 0 end)
  )
  and not exists (
    select 1 from goals gl
    join group_goals gg on gg.id = gl.group_goal_id
    where gl.id = g and ((gg.starts_on is not null and d < gg.starts_on) or (gg.ends_on is not null and d > gg.ends_on))
  );
$$;

create or replace function public.leave_group(g uuid)
returns void language plpgsql security definer set search_path = public as $$
declare heir uuid;
begin
  if exists (select 1 from groups where id = g and owner_id = auth.uid()) then
    select user_id into heir from group_members
    where group_id = g and user_id <> auth.uid()
    order by (role = 'admin') desc, joined_at
    limit 1;
    if heir is null then
      delete from groups where id = g;
      return;
    end if;
    update groups set owner_id = heir where id = g;
    update group_members set role = 'admin' where group_id = g and user_id = heir;
  end if;
  delete from group_members where group_id = g and user_id = auth.uid();
end $$;

create or replace function public.goal_group(g uuid)
returns uuid language sql security definer stable set search_path = public as $$
  select gg.group_id from goals gl join group_goals gg on gg.id = gl.group_goal_id where gl.id = g;
$$;

create table if not exists public.checkin_invalidations (
  goal_id uuid not null references public.goals(id) on delete cascade,
  day date not null,
  invalidated_by uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 300),
  created_at timestamptz not null default now(),
  primary key (goal_id, day)
);
alter table public.checkin_invalidations enable row level security;

create policy "ver invalidacoes" on public.checkin_invalidations for select using (can_see_goal(goal_id));
create policy "admin invalida" on public.checkin_invalidations for insert
  with check (invalidated_by = auth.uid() and goal_group(goal_id) is not null and is_admin(goal_group(goal_id)));
create policy "admin desfaz invalidacao" on public.checkin_invalidations for delete
  using (goal_group(goal_id) is not null and is_admin(goal_group(goal_id)));
