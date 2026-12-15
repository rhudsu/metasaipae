-- Desafio com descrição opcional de até 500 caracteres.
alter table public.group_goals add column if not exists description text check (char_length(description) <= 500);
