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
