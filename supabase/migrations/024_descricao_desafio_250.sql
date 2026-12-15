-- Descrição do desafio passa de 500 para até 250 caracteres (a 022 criou com 500).
-- Corta as que já passaram de 250 antes de trocar a regra, para a migração não falhar.
update public.group_goals set description = left(description, 250) where char_length(description) > 250;
alter table public.group_goals drop constraint if exists group_goals_description_check;
alter table public.group_goals add constraint group_goals_description_check check (char_length(description) <= 250);