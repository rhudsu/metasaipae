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
