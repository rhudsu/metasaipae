-- Anotação do dia com até 3 mídias (fotos ou vídeos). photo_url continua com a primeira foto (meta que exige foto e telas antigas).
alter table public.checkins add column if not exists media jsonb check (media is null or (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 3));
