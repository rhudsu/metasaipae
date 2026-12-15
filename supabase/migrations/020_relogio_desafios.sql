-- Relógio: a lista do dia não mostra desafio de grupo que já acabou ou ainda não começou.
-- Antes o relógio mostrava essas metas e o banco recusava a marcação ("Esse dia não pode mais ser marcado.").
-- Só troca o corpo de watch_today (mesma assinatura e permissões); nada do app usa essa função.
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
