-- Metas em dias da semana (0 = domingo ... 6 = sábado; vazio = todo dia) e ordem escolhida pela pessoa.
alter table public.goals add column if not exists weekdays smallint[];
alter table public.goals add column if not exists position integer;

alter table public.goals drop constraint if exists goals_weekdays_check;
alter table public.goals add constraint goals_weekdays_check check (
  weekdays is null or (cardinality(weekdays) between 1 and 6 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
