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
