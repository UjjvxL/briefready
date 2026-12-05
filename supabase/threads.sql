create table public.topics (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) between 1 and 160),
 owner_id uuid not null default auth.uid() references auth.users,
 owner_role text not null check (owner_role in ('Builder','Client')),
 peer_email text not null check (length(peer_email) between 3 and 320 and peer_email=lower(trim(peer_email))),
 created_at timestamptz not null default now(),
 closed_at timestamptz
);
create table public.topic_events (
 id bigint generated always as identity primary key,
 topic_id uuid not null references public.topics,
 author_id uuid not null default auth.uid() references auth.users,
 kind text not null check(kind in ('Request','Reply','Update')),
 body text not null check(length(trim(body)) between 1 and 16000),
 created_at timestamptz not null default now()
);
create index topic_event_order on public.topic_events(topic_id,id);
alter table public.topics enable row level security;
alter table public.topic_events enable row level security;
revoke all on public.topics, public.topic_events from anon, authenticated;
grant select on public.topics, public.topic_events to authenticated;
grant insert(title, owner_role, peer_email) on public.topics to authenticated;
create policy member_reads on public.topics for select to authenticated using
 (owner_id=auth.uid() or peer_email=lower(auth.jwt()->>'email'));
create policy member_creates on public.topics for insert to authenticated with check
 (owner_id=auth.uid() and peer_email<>lower(auth.jwt()->>'email') and closed_at is null);
create policy members_read_events on public.topic_events for select to authenticated using
 (exists(select 1 from public.topics t where t.id=topic_id));

-- Serialize closing and posting on the same topic. Actor and timestamps are server assigned.
create function public.record_topic_event(topic uuid, action text, message text default '')
returns void language plpgsql security definer set search_path='' as $$
declare current_topic public.topics;
begin
 select * into current_topic from public.topics where id=topic and
  (owner_id=auth.uid() or peer_email=lower(auth.jwt()->>'email')) for update;
 if not found or current_topic.closed_at is not null then raise exception 'Topic unavailable or closed'; end if;
 if action='Close' then
   update public.topics set closed_at=now() where id=topic;
   insert into public.topic_events(topic_id,author_id,kind,body) values(topic,auth.uid(),'Update','Closed this topic.');
 else
   insert into public.topic_events(topic_id,author_id,kind,body) values(topic,auth.uid(),action,trim(message));
 end if;
end $$;
revoke all on function public.record_topic_event(uuid,text,text) from public,anon;
grant execute on function public.record_topic_event(uuid,text,text) to authenticated;
