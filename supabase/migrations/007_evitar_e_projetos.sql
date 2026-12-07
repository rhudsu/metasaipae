-- Atualização: metas de "Evitar" (marcar dias limpos ou só quando furar)
alter table public.goals add column if not exists track_slips boolean not null default false;
alter table public.group_goals add column if not exists track_slips boolean not null default false;

-- Projetos: tarefas grandes divididas em etapas (tipo épico e histórias)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text check (char_length(description) <= 500),
  color text not null default '#F97316',
  due_on date,
  is_hidden boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.project_steps (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  position double precision not null default extract(epoch from clock_timestamp()),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists project_steps_project_idx on public.project_steps (project_id);

create or replace function public.can_see_project(p uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from projects where id = p and (user_id = auth.uid() or (not is_hidden and shares_group(user_id))));
$$;

create or replace function public.owns_project(p uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from projects where id = p and user_id = auth.uid());
$$;

alter table public.projects enable row level security;
alter table public.project_steps enable row level security;

create policy "ver projetos" on public.projects for select using (user_id = auth.uid() or (not is_hidden and shares_group(user_id)));
create policy "criar projetos" on public.projects for insert with check (user_id = auth.uid());
create policy "editar projetos" on public.projects for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "apagar projetos" on public.projects for delete using (user_id = auth.uid());

create policy "ver etapas" on public.project_steps for select using (can_see_project(project_id));
create policy "criar etapas" on public.project_steps for insert with check (owns_project(project_id));
create policy "editar etapas" on public.project_steps for update using (owns_project(project_id)) with check (owns_project(project_id));
create policy "apagar etapas" on public.project_steps for delete using (owns_project(project_id));
