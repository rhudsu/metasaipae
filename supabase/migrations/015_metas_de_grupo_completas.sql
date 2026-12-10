-- Metas de grupo com as mesmas opções das pessoais: dias da semana e níveis.
alter table public.group_goals add column if not exists weekdays smallint[];
alter table public.group_goals add column if not exists levels numeric[];

alter table public.group_goals drop constraint if exists group_goals_weekdays_check;
alter table public.group_goals add constraint group_goals_weekdays_check check (
  weekdays is null or (cardinality(weekdays) between 1 and 6 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
