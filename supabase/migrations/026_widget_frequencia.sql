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
