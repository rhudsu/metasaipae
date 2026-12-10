-- Diz se já existe conta com o e-mail, para o cadastro avisar logo na primeira tela.
create or replace function public.email_taken(p_email text)
returns boolean language sql security definer stable set search_path = public, auth as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)));
$$;

revoke all on function public.email_taken(text) from public;
grant execute on function public.email_taken(text) to anon, authenticated;
