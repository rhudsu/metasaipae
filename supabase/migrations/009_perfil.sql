-- Perfil com capa, foco, cidade, link e medalha em destaque (dez/2026)
alter table public.profiles add column if not exists cover_url text;
alter table public.profiles add column if not exists focus text check (char_length(focus) <= 80);
alter table public.profiles add column if not exists location text check (char_length(location) <= 60);
alter table public.profiles add column if not exists link text check (char_length(link) <= 200 and link ~* '^https?://');
alter table public.profiles add column if not exists featured_badge text check (char_length(featured_badge) <= 30);
