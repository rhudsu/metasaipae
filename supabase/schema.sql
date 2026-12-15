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
  created_at timestamptz not null default now(),
  edited_at timestamptz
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
create policy "editar posts" on public.posts for update using (user_id = auth.uid()) with check (user_id = auth.uid());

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

-- Atualização: comentários nos registros e regra de datas anteriores no grupo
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

-- Atualização: administradores, expulsar e banir
alter table public.group_members add column if not exists role text not null default 'member';
update public.group_members m set role = 'admin' from public.groups g where g.id = m.group_id and g.owner_id = m.user_id;

create table if not exists public.group_bans (
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  banned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.group_bans enable row level security;

create or replace function public.is_admin(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from groups where id = g and owner_id = auth.uid())
      or exists (select 1 from group_members where group_id = g and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.group_owner(g uuid)
returns uuid language sql security definer stable set search_path = public as $$
  select owner_id from groups where id = g;
$$;

create or replace function public.add_owner_as_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id, role) values (new.id, new.owner_id, 'admin');
  return new;
end $$;

create or replace function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select id into gid from groups where invite_code = code;
  if gid is null then raise exception 'Convite inválido'; end if;
  if exists (select 1 from group_bans where group_id = gid and user_id = auth.uid()) then
    raise exception 'Você foi removido deste grupo e não pode entrar de novo';
  end if;
  insert into group_members (group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
  return gid;
end $$;

drop policy if exists "sair do grupo" on public.group_members;
create policy "sair ou remover do grupo" on public.group_members for delete
  using (user_id = auth.uid() or (is_admin(group_id) and user_id <> group_owner(group_id)));
create policy "admin muda cargo" on public.group_members for update
  using (is_admin(group_id) and user_id <> group_owner(group_id))
  with check (role in ('admin', 'member'));

drop policy if exists "dono edita grupo" on public.groups;
create policy "admin edita grupo" on public.groups for update using (is_admin(id));

drop policy if exists "criador apaga meta do grupo" on public.group_goals;
create policy "criador ou admin apaga meta do grupo" on public.group_goals for delete
  using (created_by = auth.uid() or is_admin(group_id));

create policy "admin ve banidos" on public.group_bans for select using (is_admin(group_id));
create policy "admin bane" on public.group_bans for insert
  with check (is_admin(group_id) and banned_by = auth.uid() and user_id <> group_owner(group_id));
create policy "admin desbane" on public.group_bans for delete using (is_admin(group_id));

create or replace function public.group_bans_list(g uuid)
returns table (user_id uuid, name text, avatar_url text, created_at timestamptz)
language sql security definer stable set search_path = public as $$
  select b.user_id, p.name, p.avatar_url, b.created_at
  from group_bans b join profiles p on p.id = b.user_id
  where b.group_id = g and is_admin(g)
  order by b.created_at desc;
$$;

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

-- Atualização: comentários e reações nos posts
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post on public.post_comments (post_id, created_at);

create table if not exists public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '💪', '👏', '😂', '❤️')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);

create or replace function public.can_see_post(p uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from posts where id = p and shares_group(user_id) and (goal_id is null or can_see_goal(goal_id))
  );
$$;

alter table public.post_comments enable row level security;
alter table public.post_reactions enable row level security;

create policy "ver comentarios" on public.post_comments for select using (can_see_post(post_id));
create policy "comentar" on public.post_comments for insert with check (user_id = auth.uid() and can_see_post(post_id));
create policy "apagar comentario" on public.post_comments for delete using (
  user_id = auth.uid() or exists (select 1 from posts where id = post_id and posts.user_id = auth.uid())
);

create policy "ver reacoes" on public.post_reactions for select using (can_see_post(post_id));
create policy "reagir" on public.post_reactions for insert with check (user_id = auth.uid() and can_see_post(post_id));
create policy "tirar reacao" on public.post_reactions for delete using (user_id = auth.uid());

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

-- Seguir pessoas: quem se segue de volta vê metas, projetos e posts um do outro, mesmo sem grupo
create table if not exists public.follows (
  follower_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id);

create or replace function public.is_mutual(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from follows where follower_id = auth.uid() and followee_id = other)
     and exists (select 1 from follows where follower_id = other and followee_id = auth.uid());
$$;

create or replace function public.follow_linked(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from follows where (follower_id = auth.uid() and followee_id = other) or (follower_id = other and followee_id = auth.uid()));
$$;

create or replace function public.shares_group(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select other = auth.uid() or exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  ) or is_mutual(other);
$$;

alter table public.follows enable row level security;
create policy "ver meus follows" on public.follows for select using (follower_id = auth.uid() or followee_id = auth.uid());
create policy "seguir" on public.follows for insert with check (follower_id = auth.uid());
create policy "deixar de seguir" on public.follows for delete using (follower_id = auth.uid());

create policy "ver perfis de quem sigo ou me segue" on public.profiles for select using (follow_linked(id));

create or replace function public.search_profiles(q text)
returns table (id uuid, name text, avatar_url text) language sql security definer stable set search_path = public as $$
  select p.id, p.name, p.avatar_url from profiles p
  where auth.uid() is not null and p.id <> auth.uid() and char_length(trim(q)) >= 2
    and p.name ilike '%' || replace(replace(replace(trim(q), '\', ''), '%', ''), '_', '') || '%'
  order by p.name
  limit 20;
$$;

create or replace function public.public_profile(u uuid)
returns table (id uuid, name text, avatar_url text) language sql security definer stable set search_path = public as $$
  select p.id, p.name, p.avatar_url from profiles p where auth.uid() is not null and p.id = u;
$$;

create or replace function public.follow_counts(u uuid)
returns table (followers bigint, following bigint) language sql security definer stable set search_path = public as $$
  select (select count(*) from follows where followee_id = u), (select count(*) from follows where follower_id = u)
  where auth.uid() is not null;
$$;

-- Foto de capa do grupo (16:9)
alter table public.groups add column if not exists cover_url text;

-- Preferências de privacidade e compartilhamento (dez/2026)
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;

create or replace function public.pref_on(u uuid, key text)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select (prefs ->> key)::boolean from profiles where id = u), true);
$$;

create or replace function public.search_profiles(q text)
returns table (id uuid, name text, avatar_url text) language sql security definer stable set search_path = public as $$
  select p.id, p.name, p.avatar_url from profiles p
  where auth.uid() is not null and p.id <> auth.uid() and char_length(trim(q)) >= 2
    and coalesce((p.prefs ->> 'discoverable')::boolean, true)
    and p.name ilike '%' || replace(replace(replace(trim(q), '\', ''), '%', ''), '_', '') || '%'
  order by p.name
  limit 20;
$$;

drop policy if exists "comentar" on public.post_comments;
create policy "comentar" on public.post_comments for insert with check (
  user_id = auth.uid() and can_see_post(post_id)
  and exists (select 1 from posts where posts.id = post_id and (posts.user_id = auth.uid() or pref_on(posts.user_id, 'allow_comments')))
);

-- Perfil com capa, foco, cidade, link e medalha em destaque (dez/2026)
alter table public.profiles add column if not exists cover_url text;
alter table public.profiles add column if not exists focus text check (char_length(focus) <= 80);
alter table public.profiles add column if not exists location text check (char_length(location) <= 60);
alter table public.profiles add column if not exists link text check (char_length(link) <= 200 and link ~* '^https?://');
alter table public.profiles add column if not exists featured_badge text check (char_length(featured_badge) <= 30);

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

-- Aviso no celular para quem foi marcado com @ em post ou comentário (dez/2026)
create extension if not exists pg_net;

alter table public.post_comments drop constraint if exists post_comments_text_check;
alter table public.post_comments add constraint post_comments_text_check check (char_length(text) between 1 and 1000);

create or replace function public.notify_mentions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.text like '%@[%](%' then
    perform net.http_post(
      url := 'https://wfzxuwsvzcrmsaqokbix.supabase.co/functions/v1/lembretes',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('mention', jsonb_build_object('kind', tg_argv[0], 'id', new.id))
    );
  end if;
  return new;
end $$;

drop trigger if exists marcar_post on public.posts;
create trigger marcar_post after insert on public.posts for each row execute function public.notify_mentions('post');

drop trigger if exists marcar_comentario on public.post_comments;
create trigger marcar_comentario after insert on public.post_comments for each row execute function public.notify_mentions('comment');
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

-- Metas em dias da semana (0 = domingo ... 6 = sábado; vazio = todo dia) e ordem escolhida pela pessoa.
alter table public.goals add column if not exists weekdays smallint[];
alter table public.goals add column if not exists position integer;

alter table public.goals drop constraint if exists goals_weekdays_check;
alter table public.goals add constraint goals_weekdays_check check (
  weekdays is null or (cardinality(weekdays) between 1 and 6 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);

-- Diz se já existe conta com o e-mail, para o cadastro avisar logo na primeira tela.
create or replace function public.email_taken(p_email text)
returns boolean language sql security definer stable set search_path = public, auth as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)));
$$;

revoke all on function public.email_taken(text) from public;
grant execute on function public.email_taken(text) to anon, authenticated;

-- Metas de grupo com as mesmas opções das pessoais: dias da semana e níveis.
alter table public.group_goals add column if not exists weekdays smallint[];
alter table public.group_goals add column if not exists levels numeric[];

alter table public.group_goals drop constraint if exists group_goals_weekdays_check;
alter table public.group_goals add constraint group_goals_weekdays_check check (
  weekdays is null or (cardinality(weekdays) between 1 and 6 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);

-- Tempo real: marcar uma meta num aparelho atualiza a tela aberta nos outros.
-- Replica identity full deixa o filtro por user_id valer também quando o registro é apagado.
alter table public.checkins replica identity full;
alter table public.goals replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checkins') then
    alter publication supabase_realtime add table public.checkins;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'goals') then
    alter publication supabase_realtime add table public.goals;
  end if;
end $$;

-- Aparência (tema, cor, Hoje no lado direito) fica em profiles.prefs.appearance; tempo real avisa os outros aparelhos.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
