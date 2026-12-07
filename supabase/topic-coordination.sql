begin;
alter table public.topics add column if not exists waiting_role text check (waiting_role in ('Client','Builder'));
alter table public.topics add column if not exists waiting_reason text check (length(waiting_reason) between 1 and 240);

create table if not exists public.scope_revisions (
  id bigint generated always as identity primary key,
  topic_id uuid not null references public.topics(id),
  proposed_by uuid not null references auth.users(id),
  baseline_id bigint references public.scope_revisions(id),
  source_event bigint references public.topic_events(id),
  summary text not null check (length(summary) between 1 and 240),
  deliverable text not null check (length(deliverable) between 1 and 240),
  brief text not null check (length(brief) between 1 and 12000),
  launch_on date,
  dependency_on date,
  status text not null default 'pending' check (status in ('pending','approved','changes_requested','withdrawn')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  review_note text check (length(review_note) <= 2000)
);
create index if not exists scope_revisions_topic_order on public.scope_revisions(topic_id,id desc);
create unique index if not exists scope_revisions_one_pending on public.scope_revisions(topic_id) where status='pending';
alter table public.scope_revisions enable row level security;
revoke all on public.scope_revisions from anon,authenticated;
grant select on public.scope_revisions to authenticated;
drop policy if exists scope_members_read on public.scope_revisions;
create policy scope_members_read on public.scope_revisions for select to authenticated using
  (exists (select 1 from public.topics t where t.id=topic_id));

create or replace function public.coordinate_topic(topic uuid, command text, payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  target public.topics;
  pending public.scope_revisions;
  baseline public.scope_revisions;
  my_role text;
  other_role text;
  note text := nullif(trim(payload->>'note'),'');
  next_role text := nullif(payload->>'role','');
  source_id bigint;
  event_text text;
begin
  select * into target from public.topics where id=topic
    and (owner_id=actor or peer_email=lower(auth.jwt()->>'email')) for update;
  if not found or actor is null or target.closed_at is not null then
    raise exception 'This topic is unavailable or closed.';
  end if;
  my_role := case when target.owner_id=actor then target.owner_role
                  when target.owner_role='Builder' then 'Client' else 'Builder' end;
  other_role := case when my_role='Builder' then 'Client' else 'Builder' end;

  select * into pending from public.scope_revisions where topic_id=topic and status='pending';
  if command='waiting' then
    if pending.id is not null then raise exception 'Resolve the scope review before changing who is up next.'; end if;
    if next_role is not null and (next_role not in ('Client','Builder') or note is null or length(note)>240) then
      raise exception 'Choose a role and enter what they need to do (up to 240 characters).';
    end if;
    update public.topics set waiting_role=next_role, waiting_reason=case when next_role is not null then note end where id=topic;
    event_text := case when next_role is null then 'Cleared the next step.'
                  else 'Waiting on ' || lower(next_role) || ': ' || note end;
  elsif command='propose' then
    if pending.id is not null then raise exception 'Resolve the current scope review first.'; end if;
    select * into baseline from public.scope_revisions where topic_id=topic and status='approved' order by id desc limit 1;
    if baseline.id is distinct from (payload->>'baseline')::bigint then
      raise exception 'The agreed brief changed. Reopen the editor to use the latest version.';
    end if;
    source_id := (payload->>'source')::bigint;
    if source_id is not null and not exists (select 1 from public.topic_events where id=source_id and topic_id=topic) then
      raise exception 'Choose a message from this topic.';
    end if;
    insert into public.scope_revisions(topic_id,proposed_by,baseline_id,source_event,summary,deliverable,brief,launch_on,dependency_on)
    values(topic,actor,baseline.id,source_id,trim(payload->>'summary'),trim(payload->>'deliverable'),trim(payload->>'brief'),
      nullif(payload->>'launch','')::date,nullif(payload->>'dependency','')::date);
    update public.topics set waiting_role=other_role,waiting_reason='Review the proposed scope' where id=topic;
    event_text := 'Proposed a scope revision: ' || trim(payload->>'summary');
  elsif command in ('approve','request_changes','withdraw') then
    if pending.id is null or pending.id is distinct from (payload->>'revision')::bigint then
      raise exception 'This scope review has already been resolved.';
    end if;
    if (command='withdraw' and pending.proposed_by<>actor)
       or (command<>'withdraw' and pending.proposed_by=actor) then
      raise exception 'This action belongs to the other participant.';
    end if;
    if command='request_changes' and (note is null or length(note)>2000) then
      raise exception 'Describe what needs to change (up to 2,000 characters).';
    end if;
    update public.scope_revisions set status=case command when 'approve' then 'approved'
      when 'request_changes' then 'changes_requested' else 'withdrawn' end,
      resolved_at=now(),resolved_by=actor,review_note=case when command='request_changes' then note end where id=pending.id;
    update public.topics set waiting_role=case when command='request_changes' then other_role end,
      waiting_reason=case when command='request_changes' then 'Revise the scope proposal' end where id=topic;
    event_text := case command when 'approve' then 'Approved scope: ' || pending.summary
      when 'request_changes' then 'Requested changes: ' || note else 'Withdrew scope proposal: ' || pending.summary end;
  else
    raise exception 'Unknown topic action.';
  end if;
  insert into public.topic_events(topic_id,author_id,kind,body) values(topic,actor,'Update',event_text);
end;
$$;
revoke all on function public.coordinate_topic(uuid,text,jsonb) from public,anon;
grant execute on function public.coordinate_topic(uuid,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
