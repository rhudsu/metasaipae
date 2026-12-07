alter table public.checkins add column if not exists note text;
alter table public.groups add column if not exists allow_backfill boolean not null default true;

create or replace function public.can_log_day(g uuid, d date)
returns boolean language sql security definer stable set search_path = public as $$
  select d <= current_date + 1 and (
    d >= current_date - 1
    or not exists (
      select 1 from goals gl
      join group_goals gg on gg.id = gl.group_goal_id
      join groups gr on gr.id = gg.group_id
      where gl.id = g and not gr.allow_backfill
    )
  );
$$;

drop policy if exists "criar checkins" on public.checkins;
drop policy if exists "editar checkins" on public.checkins;
drop policy if exists "apagar checkins" on public.checkins;

create policy "criar checkins" on public.checkins for insert
  with check (user_id = auth.uid() and can_see_goal(goal_id) and can_log_day(goal_id, day));
create policy "editar checkins" on public.checkins for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and can_log_day(goal_id, day));
create policy "apagar checkins" on public.checkins for delete
  using (user_id = auth.uid() and can_log_day(goal_id, day));
