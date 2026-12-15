-- Post com até 3 mídias (fotos ou vídeos). image_url continua com a primeira foto para os posts antigos e quem lê só ela.
alter table public.posts add column if not exists media jsonb check (media is null or (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 3));
