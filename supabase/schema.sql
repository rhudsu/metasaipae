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
alter table public.posts add column if not exists media jsonb check (media is null or (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 3));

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
alter table public.group_goals add column if not exists description text check (char_length(description) <= 500);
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

-- Relógio Amazfit (Zepp OS, ex.: Bip 6): o relógio fala por Bluetooth com o app Zepp no celular,
-- e o app Zepp chama estas funções com um token que é só daquele relógio (o banco guarda apenas o hash).
-- Pareamento: o relógio mostra um código de 6 dígitos; a pessoa digita em Configurações → Relógio no app.

create table if not exists public.watch_pairings (
  code text primary key,
  secret_hash text not null unique,
  device_name text,
  user_id uuid references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes',
  created_at timestamptz not null default now()
);

create table if not exists public.watch_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  device_name text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

-- Pareamentos não têm política: só as funções abaixo leem e gravam.
alter table public.watch_pairings enable row level security;
alter table public.watch_tokens enable row level security;

drop policy if exists "ver meus relogios" on public.watch_tokens;
drop policy if exists "desconectar relogio" on public.watch_tokens;
create policy "ver meus relogios" on public.watch_tokens for select using (user_id = auth.uid());
create policy "desconectar relogio" on public.watch_tokens for delete using (user_id = auth.uid());

create or replace function public.watch_hash(t text)
returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex');
$$;

-- Relógio pede um código. Devolve o segredo uma única vez; ele vira o token depois de confirmado.
create or replace function public.watch_pair_start(p_device text default null)
returns json language plpgsql security definer volatile set search_path = public as $$
declare
  v_code text;
  v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from watch_pairings where expires_at < now();
  if (select count(*) from watch_pairings) >= 1000 then
    raise exception 'Muitos relógios conectando agora. Tente em alguns minutos.';
  end if;
  loop
    v_code := lpad(floor(random() * 1000000)::int::text, 6, '0');
    begin
      insert into watch_pairings (code, secret_hash, device_name) values (v_code, watch_hash(v_secret), left(p_device, 60));
      exit;
    exception when unique_violation then
      -- código já em uso: sorteia outro
    end;
  end loop;
  return json_build_object('code', v_code, 'secret', v_secret, 'expires_in', 600);
end $$;

-- No app (logado), a pessoa digita o código que aparece no relógio.
create or replace function public.watch_pair_confirm(p_code text)
returns json language plpgsql security definer volatile set search_path = public as $$
declare v watch_pairings;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para conectar o relógio.';
  end if;
  update watch_pairings set user_id = auth.uid()
  where code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g') and expires_at > now() and user_id is null
  returning * into v;
  if v.code is null then
    raise exception 'Código inválido ou expirado. Gere outro no relógio.';
  end if;
  return json_build_object('device_name', v.device_name);
end $$;

-- O app Zepp pergunta se o código já foi confirmado. Quando sim, o segredo passa a valer como token.
create or replace function public.watch_pair_claim(p_secret text)
returns json language plpgsql security definer volatile set search_path = public as $$
declare
  h text := watch_hash(p_secret);
  v watch_pairings;
begin
  select * into v from watch_pairings where secret_hash = h;
  if v.code is null or v.expires_at < now() then
    return json_build_object('status', 'expired');
  end if;
  if v.user_id is null then
    return json_build_object('status', 'waiting');
  end if;
  insert into watch_tokens (user_id, token_hash, device_name) values (v.user_id, h, v.device_name)
  on conflict (token_hash) do nothing;
  delete from watch_pairings where code = v.code;
  return json_build_object('status', 'ok', 'name', (select name from profiles where id = v.user_id));
end $$;

-- Interna: descobre de quem é o relógio pelo token.
create or replace function public.watch_user(p_token text)
returns uuid language plpgsql security definer volatile set search_path = public as $$
declare v uuid;
begin
  update watch_tokens set last_used_at = now() where token_hash = watch_hash(p_token) returning user_id into v;
  if v is null then
    raise exception 'relogio_desconectado' using errcode = '28000';
  end if;
  return v;
end $$;

-- Metas do dia para a tela do relógio. p_day é a data local do relógio (o banco roda em UTC).
create or replace function public.watch_today(p_token text, p_day date)
returns json language plpgsql security definer volatile set search_path = public as $$
declare
  u uuid := watch_user(p_token);
  d date := case when p_day is null or abs(p_day - current_date) > 1 then current_date else p_day end;
  ws date;
begin
  ws := d - (extract(isodow from d)::int - 1);
  return json_build_object(
    'name', (select name from profiles where id = u),
    'day', d,
    'prefs', coalesce((select prefs -> 'watch' from profiles where id = u), '{}'::jsonb),
    'goals', coalesce((
      select json_agg(x order by x.position nulls last, x.created_at)
      from (
        select g.id, g.title, g.type, g.target, g.unit, g.color, g.weekdays, g.track_slips, g.require_photo, g.position, g.created_at,
          (select c.value from checkins c where c.goal_id = g.id and c.day = d) as value,
          (select count(*) from checkins c where c.goal_id = g.id and c.day between ws and ws + 6 and c.value >= 1) as week_done
        from goals g
        where g.user_id = u and not g.archived
          -- como a tela Hoje do app: desafio de grupo fora do período não aparece (o banco não deixaria marcar)
          and not exists (
            select 1 from group_goals gg
            where gg.id = g.group_goal_id
              and ((gg.starts_on is not null and d < gg.starts_on) or (gg.ends_on is not null and d > gg.ends_on))
          )
      ) x
    ), '[]'::json)
  );
end $$;

-- Marca uma meta pelo relógio. p_add = true soma ao valor do dia (botões +), senão grava o valor.
create or replace function public.watch_checkin(p_token text, p_goal uuid, p_day date, p_value numeric, p_add boolean default false)
returns json language plpgsql security definer volatile set search_path = public as $$
declare
  u uuid := watch_user(p_token);
  g goals;
  v numeric;
begin
  select * into g from goals where id = p_goal and user_id = u and not archived;
  if g.id is null then
    raise exception 'Meta não encontrada.';
  end if;
  if not can_log_day(g.id, p_day) then
    raise exception 'Esse dia não pode mais ser marcado.';
  end if;

  if p_add then
    insert into checkins (goal_id, user_id, day, value) values (g.id, u, p_day, greatest(0, p_value))
    on conflict (goal_id, day) do update set value = greatest(0, checkins.value + p_value)
    returning value into v;
  else
    v := case when p_value < 0 then -1 else p_value end;
    if v = 0 then
      delete from checkins where goal_id = g.id and day = p_day and note is null and photo_url is null;
      update checkins set value = 0 where goal_id = g.id and day = p_day;
    else
      insert into checkins (goal_id, user_id, day, value) values (g.id, u, p_day, v)
      on conflict (goal_id, day) do update set value = excluded.value;
    end if;
  end if;

  if not photo_ok(g.id, v, (select photo_url from checkins where goal_id = g.id and day = p_day)) then
    raise exception 'Essa meta pede foto: marque pelo celular.';
  end if;
  return json_build_object('value', v);
end $$;

-- O relógio se desconecta sozinho (ex.: botão Sair no app Zepp).
create or replace function public.watch_disconnect(p_token text)
returns void language sql security definer volatile set search_path = public as $$
  delete from watch_tokens where token_hash = watch_hash(p_token);
$$;

-- No Supabase as funções novas já nascem liberadas para anon/authenticated: fechamos e abrimos só o necessário.
revoke all on function public.watch_user(text) from public, anon, authenticated;
revoke all on function public.watch_pair_confirm(text) from public, anon;
grant execute on function public.watch_pair_confirm(text) to authenticated;
grant execute on function public.watch_pair_start(text) to anon, authenticated;
grant execute on function public.watch_pair_claim(text) to anon, authenticated;
grant execute on function public.watch_today(text, date) to anon, authenticated;
grant execute on function public.watch_checkin(text, uuid, date, numeric, boolean) to anon, authenticated;
grant execute on function public.watch_disconnect(text) to anon, authenticated;

-- Relógio: ver os posts dos amigos e reagir pelo relógio (Amazfit), com o token do relógio.
-- As duas funções fazem o banco enxergar "quem está logado" como o dono do relógio só dentro da chamada,
-- para usar as mesmas regras do app (shares_group, can_see_goal, can_see_post): o relógio vê só o que o app mostraria.

create or replace function public.watch_as(u uuid)
returns void language plpgsql volatile set search_path = public as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
end $$;

-- Posts dos últimos 7 dias de quem a pessoa vê no feed, sem os dela, do mais novo ao mais velho.
create or replace function public.watch_feed(p_token text, p_limit int default 20)
returns json language plpgsql security definer volatile set search_path = public as $$
declare u uuid := watch_user(p_token);
begin
  perform watch_as(u);
  return coalesce((
    select json_agg(x order by x.created_at desc)
    from (
      select p.id, p.created_at, left(p.text, 300) as text,
        (p.image_url is not null or coalesce(jsonb_array_length(p.media), 0) > 0) as media,
        pr.name, g.title as goal, g.color,
        (select json_object_agg(e.emoji, e.n) from (select r.emoji, count(*) as n from post_reactions r where r.post_id = p.id group by r.emoji) e) as reactions,
        coalesce((select json_agg(r.emoji) from post_reactions r where r.post_id = p.id and r.user_id = u), '[]'::json) as mine
      from posts p
      join profiles pr on pr.id = p.user_id
      left join goals g on g.id = p.goal_id
      where p.user_id <> u
        and p.created_at > now() - interval '7 days'
        and shares_group(p.user_id)
        and (p.goal_id is null or can_see_goal(p.goal_id))
      order by p.created_at desc
      limit least(greatest(coalesce(p_limit, 20), 1), 30)
    ) x
  ), '[]'::json);
end $$;

-- No relógio a pessoa tem uma reação por post: p_emoji troca a dela por essa; null tira.
-- Mandar a mesma coisa duas vezes dá no mesmo (o relógio reenvia quando a conexão falha).
create or replace function public.watch_react(p_token text, p_post uuid, p_emoji text)
returns json language plpgsql security definer volatile set search_path = public as $$
declare u uuid := watch_user(p_token);
begin
  perform watch_as(u);
  if p_emoji is not null and p_emoji not in ('🔥', '💪', '👏', '😂', '❤️') then
    raise exception 'Reação inválida';
  end if;
  if not can_see_post(p_post) then
    return json_build_object('ok', false);
  end if;
  delete from post_reactions where post_id = p_post and user_id = u and (p_emoji is null or emoji <> p_emoji);
  if p_emoji is not null then
    insert into post_reactions (post_id, user_id, emoji) values (p_post, u, p_emoji) on conflict do nothing;
  end if;
  return json_build_object('ok', true);
end $$;

revoke all on function public.watch_as(uuid) from public, anon, authenticated;
revoke all on function public.watch_feed(text, int) from public;
revoke all on function public.watch_react(text, uuid, text) from public;
grant execute on function public.watch_feed(text, int) to anon, authenticated;
grant execute on function public.watch_react(text, uuid, text) to anon, authenticated;

-- 025: anotação com mídias
alter table public.checkins add column if not exists media jsonb check (media is null or (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 3));

-- 026: widget de frequência
-- Widget de frequência do app Android: os registros de uma meta, um valor por dia.
-- Só cria uma função nova; nada do que já existe muda.
create or replace function public.watch_history(p_token text, p_goal uuid, p_from date)
returns json language plpgsql security definer volatile set search_path = public as $$
declare u uuid := watch_user(p_token);
begin
  return coalesce((
    select json_object_agg(c.day, c.value)
    from checkins c
    join goals g on g.id = c.goal_id
    where c.goal_id = p_goal
      and g.user_id = u
      and c.user_id = u
      and c.day >= greatest(p_from, current_date - 400)
  ), '{}'::json);
end $$;

revoke all on function public.watch_history(text, uuid, date) from public;
grant execute on function public.watch_history(text, uuid, date) to anon, authenticated;
