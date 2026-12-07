-- Aviso no celular para quem foi marcado com @ em post ou comentário (dez/2026)
create extension if not exists pg_net;

alter table public.post_comments drop constraint if exists post_comments_text_check;
alter table public.post_comments add constraint post_comments_text_check check (char_length(text) between 1 and 1000);

create or replace function public.notify_mentions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.text like '%@[%](%' then
    perform net.http_post(
      url := 'https://wfzxuwsvzcrmsaqokbix.supabase.co/functions/v1/lembretes',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('mention', jsonb_build_object('kind', tg_argv[0], 'id', new.id))
    );
  end if;
  return new;
end $$;

drop trigger if exists marcar_post on public.posts;
create trigger marcar_post after insert on public.posts for each row execute function public.notify_mentions('post');

drop trigger if exists marcar_comentario on public.post_comments;
create trigger marcar_comentario after insert on public.post_comments for each row execute function public.notify_mentions('comment');
