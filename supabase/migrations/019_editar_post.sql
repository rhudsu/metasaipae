-- Dono pode editar o próprio post (texto e foto); edited_at mostra "editado" no feed.
alter table public.posts add column if not exists edited_at timestamptz;
drop policy if exists "editar posts" on public.posts;
create policy "editar posts" on public.posts for update using (user_id = auth.uid()) with check (user_id = auth.uid());
