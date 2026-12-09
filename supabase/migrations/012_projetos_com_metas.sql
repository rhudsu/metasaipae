-- Projetos passam a reunir metas; cada meta pode ter níveis (ex.: 5, 10, 15, 21 km).
alter table public.goals add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.goals add column if not exists levels numeric[];
create index if not exists goals_project_idx on public.goals (project_id);

alter table public.goals drop constraint if exists goals_levels_check;
alter table public.goals add constraint goals_levels_check check (levels is null or (cardinality(levels) between 2 and 12));

create or replace function public.goals_project_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is not null and not exists (select 1 from projects where id = new.project_id and user_id = new.user_id) then
    raise exception 'A meta só pode entrar em um projeto seu.';
  end if;
  return new;
end $$;

drop trigger if exists goals_project_owner on public.goals;
create trigger goals_project_owner before insert or update of project_id, user_id on public.goals
  for each row execute function public.goals_project_owner();
