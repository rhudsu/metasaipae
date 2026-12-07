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
