begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thread-attachments', 'thread-attachments', false, 6291456, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
  'application/pdf', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv', 'application/zip', 'video/mp4'
]) on conflict (id) do update set
  public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

alter table public.topic_events add column if not exists attachments jsonb not null default '[]';
alter table public.topic_events drop constraint if exists topic_events_body_check;
alter table public.topic_events drop constraint if exists topic_events_content_check;
alter table public.topic_events add constraint topic_events_content_check check (
  jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 5
  and length(trim(body)) <= 16000 and (length(trim(body)) > 0 or jsonb_array_length(attachments) > 0)
);

drop policy if exists thread_file_stage on storage.objects;
create policy thread_file_stage on storage.objects for insert to authenticated
with check (
  bucket_id = 'thread-attachments'
  and split_part(name, '/', 2) = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$'
  and exists (
    select 1 from public.topics t
    where t.id::text = split_part(name, '/', 1) and t.closed_at is null
  )
);

drop policy if exists thread_file_read on storage.objects;
create policy thread_file_read on storage.objects for select to authenticated
using (
  bucket_id = 'thread-attachments'
  and exists (select 1 from public.topics t where t.id::text = split_part(name, '/', 1))
  and (
    owner_id = (select auth.uid())::text
    or exists (
      select 1 from public.topic_events e
      where e.topic_id::text = split_part(name, '/', 1)
        and e.attachments @> jsonb_build_array(jsonb_build_object('path', name))
    )
  )
);

drop policy if exists thread_file_discard on storage.objects;
create policy thread_file_discard on storage.objects for delete to authenticated
using (
  bucket_id = 'thread-attachments' and owner_id = (select auth.uid())::text
  and not exists (
    select 1 from public.topic_events e
    where e.topic_id::text = split_part(name, '/', 1)
      and e.attachments @> jsonb_build_array(jsonb_build_object('path', name))
  )
);

-- Leave the existing RPC in place for text-only clients and closing.
create or replace function public.post_topic_attachments(topic uuid, action text, message text, materials jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_topic public.topics;
  item jsonb;
  clean jsonb := '[]';
  locator text;
  display_name text;
  file_meta jsonb;
begin
  select * into current_topic from public.topics where id = topic and
    (owner_id = actor or peer_email = lower(auth.jwt()->>'email')) for update;
  if not found or current_topic.closed_at is not null then raise exception 'Topic unavailable or closed'; end if;
  if action is null or action not in ('Request','Reply','Update')
    or materials is null or jsonb_typeof(materials) <> 'array' then
    raise exception 'Invalid message attachments';
  end if;
  if jsonb_array_length(materials) not between 1 and 5 then raise exception 'Attach up to five items'; end if;

  for item in select value from jsonb_array_elements(materials) loop
    if item->>'kind' = 'file' then
      locator := item->>'path';
      display_name := item->>'name';
      if display_name is null or length(trim(display_name)) not between 1 and 180
        or display_name ~ '[[:cntrl:]/\\]'
        or locator is null or locator !~ ('^' || topic::text || '/' || actor::text || '/[0-9a-f-]{36}$') then
        raise exception 'Invalid file attachment';
      end if;
      select metadata into file_meta from storage.objects
      where bucket_id = 'thread-attachments' and name = locator and owner_id = actor::text
      for update;
      if not found then raise exception 'Attachment has not finished uploading'; end if;
      if clean @> jsonb_build_array(jsonb_build_object('path', locator)) then raise exception 'Duplicate attachment'; end if;
      clean := clean || jsonb_build_object(
        'kind', 'file', 'path', locator, 'name', trim(display_name),
        'bytes', file_meta->'size', 'mime', file_meta->'mimetype'
      );
    elsif item->>'kind' = 'link' then
      locator := item->>'url';
      if locator is null or length(locator) > 2048 or locator !~* '^https?://[^[:space:][:cntrl:]]+$' then
        raise exception 'Invalid attachment link';
      end if;
      clean := clean || jsonb_build_object('kind', 'link', 'url', locator);
    else
      raise exception 'Invalid attachment type';
    end if;
  end loop;

  insert into public.topic_events (topic_id, author_id, kind, body, attachments)
    values (topic, actor, action, trim(coalesce(message, '')), clean);
end;
$$;
revoke all on function public.post_topic_attachments(uuid,text,text,jsonb) from public,anon;
grant execute on function public.post_topic_attachments(uuid,text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
