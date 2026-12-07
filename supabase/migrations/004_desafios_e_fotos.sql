-- Atualização: desafios de curto período e metas com foto obrigatória
alter table public.group_goals add column if not exists starts_on date;
alter table public.group_goals add column if not exists ends_on date;
alter table public.group_goals add column if not exists require_photo boolean not null default false;
alter table public.goals add column if not exists require_photo boolean not null default false;
alter table public.checkins add column if not exists photo_url text;

create or replace function public.can_log_day(g uuid, d date)
returns boolean language sql security definer stable set search_path = public as $$
  select d <= current_date + 1
  and (
    d >= current_date - 1
    or not exists (
      select 1 from goals gl
      join group_goals gg on gg.id = gl.group_goal_id
      join groups gr on gr.id = gg.group_id
      where gl.id = g and not gr.allow_backfill
    )
  )
  and not exists (
    select 1 from goals gl
    join group_goals gg on gg.id = gl.group_goal_id
    where gl.id = g and ((gg.starts_on is not null and d < gg.starts_on) or (gg.ends_on is not null and d > gg.ends_on))
  );
$$;

create or replace function public.photo_ok(g uuid, v numeric, photo text)
returns boolean language sql security definer stable set search_path = public as $$
  select v <= 0 or photo is not null or not coalesce((select require_photo from goals where id = g), false);
$$;

drop policy if exists "criar checkins" on public.checkins;
drop policy if exists "editar checkins" on public.checkins;

create policy "criar checkins" on public.checkins for insert
  with check (user_id = auth.uid() and can_see_goal(goal_id) and can_log_day(goal_id, day) and photo_ok(goal_id, value, photo_url));
create policy "editar checkins" on public.checkins for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and can_log_day(goal_id, day) and photo_ok(goal_id, value, photo_url));
