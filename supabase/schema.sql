-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez).

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Sem nome',
  avatar_url text,
  bio text,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default substr(md5(random()::text), 1, 8),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  type text not null,
  target numeric not null default 1,
  unit text,
  color text not null default '#39d353',
  is_hidden boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  value numeric not null default 0,
  created_at timestamptz not null default now(),
  unique (goal_id, day)
);

create table public.goal_changes (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  old_target numeric not null,
  new_target numeric not null,
  reason text,
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  text text,
  image_url text,
  created_at timestamptz not null default now()
);

create index on public.checkins (user_id, day);
create index on public.posts (created_at desc);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_member(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;

create or replace function public.shares_group(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select other = auth.uid() or exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

create or replace function public.can_see_goal(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from goals
    where id = g and (user_id = auth.uid() or (not is_hidden and shares_group(user_id)))
  );
$$;

create or replace function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select id into gid from groups where invite_code = code;
  if gid is null then raise exception 'Convite inválido'; end if;
  insert into group_members (group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
  return gid;
end $$;

create or replace function public.group_preview(code text)
returns table (id uuid, name text, members bigint) language sql security definer stable set search_path = public as $$
  select g.id, g.name, (select count(*) from group_members m where m.group_id = g.id)
  from groups g where g.invite_code = code;
$$;

create or replace function public.add_owner_as_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id) values (new.id, new.owner_id);
  return new;
end $$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.add_owner_as_member();

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.goals enable row level security;
alter table public.checkins enable row level security;
alter table public.goal_changes enable row level security;
alter table public.posts enable row level security;

create policy "ver perfis de amigos" on public.profiles for select using (shares_group(id));
create policy "editar meu perfil" on public.profiles for update using (id = auth.uid());

create policy "ver meus grupos" on public.groups for select using (owner_id = auth.uid() or is_member(id));
create policy "criar grupo" on public.groups for insert with check (owner_id = auth.uid());
create policy "dono edita grupo" on public.groups for update using (owner_id = auth.uid());
create policy "dono apaga grupo" on public.groups for delete using (owner_id = auth.uid());

create policy "ver membros" on public.group_members for select using (is_member(group_id));
create policy "sair do grupo" on public.group_members for delete using (user_id = auth.uid());

create policy "ver metas" on public.goals for select using (user_id = auth.uid() or (not is_hidden and shares_group(user_id)));
create policy "criar metas" on public.goals for insert with check (user_id = auth.uid());
create policy "editar metas" on public.goals for update using (user_id = auth.uid());
create policy "apagar metas" on public.goals for delete using (user_id = auth.uid());

create policy "ver checkins" on public.checkins for select using (can_see_goal(goal_id));
create policy "criar checkins" on public.checkins for insert with check (user_id = auth.uid() and can_see_goal(goal_id));
create policy "editar checkins" on public.checkins for update using (user_id = auth.uid());
create policy "apagar checkins" on public.checkins for delete using (user_id = auth.uid());

create policy "ver evolucoes" on public.goal_changes for select using (can_see_goal(goal_id));
create policy "criar evolucoes" on public.goal_changes for insert with check (user_id = auth.uid());

create policy "ver posts" on public.posts for select using (shares_group(user_id) and (goal_id is null or can_see_goal(goal_id)));
create policy "criar posts" on public.posts for insert with check (user_id = auth.uid());
create policy "apagar posts" on public.posts for delete using (user_id = auth.uid());

insert into storage.buckets (id, name, public) values ('posts', 'posts', true)
on conflict (id) do nothing;

create policy "subir fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "apagar fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Metas do grupo (desafios que os membros aceitam)

create table public.group_goals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  type text not null,
  target numeric not null default 1,
  unit text,
  color text not null default '#39d353',
  created_at timestamptz not null default now()
);

create table public.group_goal_declines (
  group_goal_id uuid references public.group_goals(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (group_goal_id, user_id)
);

alter table public.goals add column group_goal_id uuid references public.group_goals(id) on delete set null;
create unique index goals_one_per_group_goal on public.goals (user_id, group_goal_id) where group_goal_id is not null;

alter table public.group_goals enable row level security;
alter table public.group_goal_declines enable row level security;

create policy "ver metas do grupo" on public.group_goals for select using (is_member(group_id));
create policy "criar meta do grupo" on public.group_goals for insert with check (created_by = auth.uid() and is_member(group_id));
create policy "criador apaga meta do grupo" on public.group_goals for delete using (created_by = auth.uid());

create policy "ver recusas" on public.group_goal_declines for select using (user_id = auth.uid());
create policy "recusar" on public.group_goal_declines for insert with check (user_id = auth.uid());
create policy "desfazer recusa" on public.group_goal_declines for delete using (user_id = auth.uid());

drop policy "criar metas" on public.goals;
create policy "criar metas" on public.goals for insert with check (
  user_id = auth.uid()
  and (group_goal_id is null or exists (select 1 from group_goals gg where gg.id = group_goal_id and is_member(gg.group_id)))
);
