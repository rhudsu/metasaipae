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
    'goals', coalesce((
      select json_agg(x order by x.position nulls last, x.created_at)
      from (
        select g.id, g.title, g.type, g.target, g.unit, g.color, g.weekdays, g.track_slips, g.require_photo, g.position, g.created_at,
          (select c.value from checkins c where c.goal_id = g.id and c.day = d) as value,
          (select count(*) from checkins c where c.goal_id = g.id and c.day between ws and ws + 6 and c.value >= 1) as week_done
        from goals g
        where g.user_id = u and not g.archived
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
