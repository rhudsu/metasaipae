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
