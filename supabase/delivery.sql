-- BriefReady delivery loop.
-- Adds practice topics, shareable scope decisions with GitHub context, GitHub issues created
-- from approved scope, and acceptance checks that return to "needs retest" when scope changes.
-- Apply after threads.sql, thread-attachments.sql and topic-coordination.sql. Safe to re-run.
begin;

-- ---------------------------------------------------------------------------------------------
-- Topics: practice mode and a linked GitHub repository
-- ---------------------------------------------------------------------------------------------
alter table public.topics add column if not exists practice boolean not null default false;
alter table public.topics add column if not exists github_repo text;
alter table public.topics drop constraint if exists topics_github_repo_check;
alter table public.topics add constraint topics_github_repo_check
  check (github_repo ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}$');

grant insert(practice) on public.topics to authenticated;

-- A practice topic is shared with your own address so one person can play both roles.
-- Every other topic must invite someone else.
drop policy if exists member_creates on public.topics;
create policy member_creates on public.topics for insert to authenticated with check (
  owner_id = auth.uid() and closed_at is null and
  case when practice then peer_email = lower(auth.jwt()->>'email')
       else peer_email <> lower(auth.jwt()->>'email') end
);

alter table public.topic_events add column if not exists author_role text;
alter table public.topic_events drop constraint if exists topic_events_author_role_check;
alter table public.topic_events add constraint topic_events_author_role_check
  check (author_role in ('Client','Builder'));

-- ---------------------------------------------------------------------------------------------
-- Internal helpers. Only the security-definer functions below call these.
-- ---------------------------------------------------------------------------------------------

-- The role the current participant acts in. Practice topics accept the requested role.
create or replace function public.topic_role(target public.topics, actor uuid, requested text default null)
returns text language sql immutable set search_path = '' as $$
  select case
    when target.practice then case when requested in ('Client','Builder') then requested else target.owner_role end
    when target.owner_id = actor then target.owner_role
    when target.owner_role = 'Builder' then 'Client'
    else 'Builder' end
$$;

-- Lock an open topic the signed-in user belongs to, or explain why it is unavailable.
create or replace function public.open_member_topic(topic uuid)
returns public.topics language plpgsql set search_path = '' as $$
declare target public.topics;
begin
  select * into target from public.topics where id = topic
    and (owner_id = auth.uid() or peer_email = lower(auth.jwt()->>'email')) for update;
  if not found or auth.uid() is null then raise exception 'This topic is unavailable.'; end if;
  if target.closed_at is not null then raise exception 'This topic is closed.'; end if;
  return target;
end $$;

create or replace function public.parse_id(value text)
returns bigint language sql immutable set search_path = '' as $$
  select case when value ~ '^[0-9]{1,18}$' then value::bigint end
$$;

create or replace function public.parse_day(value text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if value is null or value = '' then return null; end if;
  if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Use a valid calendar date.'; end if;
  return value::date;
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Use a valid calendar date.';
end $$;

create or replace function public.deliverable_key(value text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(value), '[[:space:]]+', ' ', 'g'))
$$;

create or replace function public.is_web_link(value text)
returns boolean language sql immutable set search_path = '' as $$
  select value is not null and length(value) <= 2048 and value ~* '^https?://[^[:space:][:cntrl:]]+$'
$$;

-- Validate attachments for a message: uploaded files owned by the actor in this topic, or web links.
create or replace function public.clean_materials(topic uuid, actor uuid, materials jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  item jsonb;
  clean jsonb := '[]';
  locator text;
  display_name text;
  file_meta jsonb;
begin
  if materials is null or jsonb_typeof(materials) <> 'array' then raise exception 'Invalid message attachments'; end if;
  if jsonb_array_length(materials) > 5 then raise exception 'Attach up to five items'; end if;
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
      if not public.is_web_link(locator) then raise exception 'Invalid attachment link'; end if;
      clean := clean || jsonb_build_object('kind', 'link', 'url', locator);
    else
      raise exception 'Invalid attachment type';
    end if;
  end loop;
  return clean;
end $$;

revoke all on function public.topic_role(public.topics, uuid, text) from public, anon, authenticated;
revoke all on function public.open_member_topic(uuid) from public, anon, authenticated;
revoke all on function public.parse_id(text) from public, anon, authenticated;
revoke all on function public.parse_day(text) from public, anon, authenticated;
revoke all on function public.deliverable_key(text) from public, anon, authenticated;
revoke all on function public.clean_materials(uuid, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Scope revisions: acceptance check, GitHub context and the issue created after approval
-- ---------------------------------------------------------------------------------------------
alter table public.scope_revisions add column if not exists proposed_role text;
alter table public.scope_revisions add column if not exists resolved_role text;
alter table public.scope_revisions add column if not exists acceptance_check text;
alter table public.scope_revisions add column if not exists github_ref text;
alter table public.scope_revisions add column if not exists issue_repo text;
alter table public.scope_revisions add column if not exists issue_url text;
alter table public.scope_revisions add column if not exists issue_number integer;
alter table public.scope_revisions add column if not exists issue_claimed_at timestamptz;
alter table public.scope_revisions add column if not exists issue_claimed_by uuid references auth.users(id);

alter table public.scope_revisions drop constraint if exists scope_revisions_roles_check;
alter table public.scope_revisions add constraint scope_revisions_roles_check
  check (proposed_role in ('Client','Builder') and (resolved_role is null or resolved_role in ('Client','Builder'))) not valid;
alter table public.scope_revisions drop constraint if exists scope_revisions_acceptance_check;
alter table public.scope_revisions add constraint scope_revisions_acceptance_check
  check (length(trim(acceptance_check)) between 1 and 600);
alter table public.scope_revisions drop constraint if exists scope_revisions_github_ref_check;
alter table public.scope_revisions add constraint scope_revisions_github_ref_check
  check (github_ref ~ '^https://github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}/(issues|pull)/[1-9][0-9]{0,9}$');
alter table public.scope_revisions drop constraint if exists scope_revisions_issue_check;
alter table public.scope_revisions add constraint scope_revisions_issue_check
  check (issue_url ~ '^https://github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}/issues/[1-9][0-9]{0,9}$');

update public.scope_revisions r set proposed_role = public.topic_role(t, r.proposed_by)
  from public.topics t where t.id = r.topic_id and r.proposed_role is null;
update public.scope_revisions r set resolved_role = public.topic_role(t, r.resolved_by)
  from public.topics t where t.id = r.topic_id and r.resolved_by is not null and r.resolved_role is null;
alter table public.scope_revisions validate constraint scope_revisions_roles_check;

-- ---------------------------------------------------------------------------------------------
-- Acceptance checks: one per deliverable, with a history of client results
-- ---------------------------------------------------------------------------------------------
create table if not exists public.acceptance_checks (
  id bigint generated always as identity primary key,
  topic_id uuid not null references public.topics(id),
  deliverable text not null check (length(trim(deliverable)) between 1 and 240),
  deliverable_key text not null,
  criteria text not null check (length(trim(criteria)) between 1 and 600),
  revision_id bigint not null references public.scope_revisions(id),
  status text not null default 'untested'
    check (status in ('untested','passed','failed','blocked','needs_retest')),
  preview_url text check (preview_url is null or public.is_web_link(preview_url)),
  preview_set_at timestamptz,
  retest_revision_id bigint references public.scope_revisions(id),
  updated_at timestamptz not null default now(),
  unique (topic_id, deliverable_key)
);

create table if not exists public.check_results (
  id bigint generated always as identity primary key,
  check_id bigint not null references public.acceptance_checks(id),
  topic_id uuid not null references public.topics(id),
  revision_id bigint not null references public.scope_revisions(id),
  event_id bigint references public.topic_events(id),
  outcome text not null check (outcome in ('passed','failed','blocked')),
  evidence text not null default '' check (length(evidence) <= 2000),
  evidence_url text check (evidence_url is null or public.is_web_link(evidence_url)),
  preview_url text,
  recorded_by uuid not null references auth.users(id),
  recorded_role text not null check (recorded_role in ('Client','Builder')),
  created_at timestamptz not null default now()
);
create index if not exists check_results_topic_order on public.check_results(topic_id, id desc);

alter table public.acceptance_checks enable row level security;
alter table public.check_results enable row level security;
revoke all on public.acceptance_checks, public.check_results from anon, authenticated;
grant select on public.acceptance_checks, public.check_results to authenticated;
drop policy if exists checks_members_read on public.acceptance_checks;
create policy checks_members_read on public.acceptance_checks for select to authenticated using
  (exists (select 1 from public.topics t where t.id = topic_id));
drop policy if exists results_members_read on public.check_results;
create policy results_members_read on public.check_results for select to authenticated using
  (exists (select 1 from public.topics t where t.id = topic_id));

-- ---------------------------------------------------------------------------------------------
-- Messages: record the acting role so practice topics read like a two-person conversation
-- ---------------------------------------------------------------------------------------------
drop function if exists public.record_topic_event(uuid, text, text);
create or replace function public.record_topic_event(topic uuid, action text, message text default '', as_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.topics := public.open_member_topic(topic);
  my_role text := public.topic_role(target, auth.uid(), as_role);
begin
  if action = 'Close' then
    update public.topics set closed_at = now() where id = topic;
    insert into public.topic_events(topic_id, author_id, author_role, kind, body)
      values (topic, auth.uid(), my_role, 'Update', 'Closed this topic.');
    return;
  end if;
  if action is null or action not in ('Request','Reply','Update') then raise exception 'Choose a message type.'; end if;
  if length(trim(coalesce(message, ''))) = 0 then raise exception 'Write a message before sending.'; end if;
  if length(trim(message)) > 16000 then raise exception 'Shorten this message to 16,000 characters.'; end if;
  insert into public.topic_events(topic_id, author_id, author_role, kind, body)
    values (topic, auth.uid(), my_role, action, trim(message));
end $$;
revoke all on function public.record_topic_event(uuid, text, text, text) from public, anon;
grant execute on function public.record_topic_event(uuid, text, text, text) to authenticated;

drop function if exists public.post_topic_attachments(uuid, text, text, jsonb);
create or replace function public.post_topic_attachments(topic uuid, action text, message text, materials jsonb, as_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  target public.topics := public.open_member_topic(topic);
  clean jsonb;
begin
  if action is null or action not in ('Request','Reply','Update') then raise exception 'Invalid message attachments'; end if;
  if materials is null or jsonb_typeof(materials) <> 'array' or jsonb_array_length(materials) not between 1 and 5 then
    raise exception 'Attach up to five items';
  end if;
  clean := public.clean_materials(topic, actor, materials);
  insert into public.topic_events (topic_id, author_id, author_role, kind, body, attachments)
    values (topic, actor, public.topic_role(target, actor, as_role), action, trim(coalesce(message, '')), clean);
end $$;
revoke all on function public.post_topic_attachments(uuid, text, text, jsonb, text) from public, anon;
grant execute on function public.post_topic_attachments(uuid, text, text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Scope coordination, preview links and the linked repository
-- ---------------------------------------------------------------------------------------------
create or replace function public.coordinate_topic(topic uuid, command text, payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  target public.topics := public.open_member_topic(topic);
  my_role text := public.topic_role(target, actor, payload->>'as');
  other_role text;
  pending public.scope_revisions;
  baseline public.scope_revisions;
  item public.acceptance_checks;
  note text := nullif(trim(payload->>'note'), '');
  next_role text := nullif(payload->>'role', '');
  summary text := trim(coalesce(payload->>'summary', ''));
  deliverable text := regexp_replace(trim(coalesce(payload->>'deliverable', '')), '[[:space:]]+', ' ', 'g');
  brief text := trim(coalesce(payload->>'brief', ''));
  acceptance text := trim(coalesce(payload->>'acceptance', ''));
  github_link text := nullif(trim(payload->>'github_ref'), '');
  link text := nullif(trim(payload->>'url'), '');
  repo text := nullif(trim(payload->>'repo'), '');
  launch_day date;
  dependency_day date;
  source_id bigint;
  event_text text;
  follow_up text;
begin
  other_role := case when my_role = 'Builder' then 'Client' else 'Builder' end;
  select * into pending from public.scope_revisions where topic_id = topic and status = 'pending';

  if command = 'waiting' then
    if pending.id is not null then raise exception 'Resolve the scope review before changing who is up next.'; end if;
    if next_role is not null and (next_role not in ('Client','Builder') or note is null or length(note) > 240) then
      raise exception 'Choose a role and enter what they need to do (up to 240 characters).';
    end if;
    update public.topics set waiting_role = next_role, waiting_reason = case when next_role is not null then note end where id = topic;
    event_text := case when next_role is null then 'Cleared the next step.'
                  else 'Waiting on ' || lower(next_role) || ': ' || note end;

  elsif command = 'propose' then
    if pending.id is not null then raise exception 'Resolve the current scope review first.'; end if;
    select * into baseline from public.scope_revisions where topic_id = topic and status = 'approved' order by id desc limit 1;
    if baseline.id is distinct from public.parse_id(payload->>'baseline') then
      raise exception 'The agreed brief changed. Reopen the editor to use the latest version.';
    end if;
    if length(summary) not between 1 and 240 then raise exception 'Describe the change in up to 240 characters.'; end if;
    if length(deliverable) not between 1 and 240 then raise exception 'Name the affected deliverable in up to 240 characters.'; end if;
    if length(brief) not between 1 and 12000 then raise exception 'Enter the proposed brief (up to 12,000 characters).'; end if;
    if length(acceptance) not between 1 and 600 then
      raise exception 'Add an acceptance check (up to 600 characters) that shows the deliverable works.';
    end if;
    if github_link is not null and github_link !~ '^https://github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}/(issues|pull)/[1-9][0-9]{0,9}$' then
      raise exception 'Use a GitHub issue or pull request link, like https://github.com/owner/repo/issues/12.';
    end if;
    launch_day := public.parse_day(payload->>'launch');
    dependency_day := public.parse_day(payload->>'dependency');
    source_id := public.parse_id(payload->>'source');
    if payload->>'source' is not null and (source_id is null or not exists
      (select 1 from public.topic_events where id = source_id and topic_id = topic)) then
      raise exception 'Choose a message from this topic.';
    end if;
    insert into public.scope_revisions(topic_id, proposed_by, proposed_role, baseline_id, source_event, summary, deliverable,
      brief, acceptance_check, github_ref, launch_on, dependency_on)
    values (topic, actor, my_role, baseline.id, source_id, summary, deliverable, brief, acceptance, github_link, launch_day, dependency_day);
    update public.topics set waiting_role = other_role, waiting_reason = 'Review the proposed scope' where id = topic;
    event_text := 'Proposed a scope revision: ' || summary;

  elsif command in ('approve', 'request_changes', 'withdraw') then
    if pending.id is null or pending.id is distinct from public.parse_id(payload->>'revision') then
      raise exception 'This scope review has already been resolved.';
    end if;
    if (command = 'withdraw' and pending.proposed_role is distinct from my_role)
       or (command <> 'withdraw' and pending.proposed_role = my_role) then
      raise exception 'This action belongs to the other participant.';
    end if;
    if command = 'request_changes' and (note is null or length(note) > 2000) then
      raise exception 'Describe what needs to change (up to 2,000 characters).';
    end if;
    update public.scope_revisions set
      status = case command when 'approve' then 'approved' when 'request_changes' then 'changes_requested' else 'withdrawn' end,
      resolved_at = now(), resolved_by = actor, resolved_role = my_role,
      review_note = case when command = 'request_changes' then note end
    where id = pending.id;
    update public.topics set waiting_role = case when command = 'request_changes' then other_role end,
      waiting_reason = case when command = 'request_changes' then 'Revise the scope proposal' end where id = topic;
    event_text := case command when 'approve' then 'Approved scope: ' || pending.summary
      when 'request_changes' then 'Requested changes: ' || note else 'Withdrew scope proposal: ' || pending.summary end;

    if command = 'approve' then
      -- Keep one acceptance check per deliverable. A changed deliverable invalidates its last result.
      select * into item from public.acceptance_checks
        where topic_id = topic and deliverable_key = public.deliverable_key(pending.deliverable) for update;
      if item.id is null then
        if pending.acceptance_check is not null then
          insert into public.acceptance_checks(topic_id, deliverable, deliverable_key, criteria, revision_id)
          values (topic, pending.deliverable, public.deliverable_key(pending.deliverable), pending.acceptance_check, pending.id);
        end if;
      else
        -- Keep the deliverable's first spelling so the card doesn't rename when someone types it differently.
        update public.acceptance_checks set
          criteria = coalesce(pending.acceptance_check, item.criteria),
          revision_id = pending.id,
          status = case when item.status = 'untested' then 'untested' else 'needs_retest' end,
          retest_revision_id = case when item.status = 'untested' then item.retest_revision_id else pending.id end,
          updated_at = now()
        where id = item.id;
        if item.status <> 'untested' then
          follow_up := item.deliverable || ' needs a retest because the approved scope changed.';
        end if;
      end if;
    end if;

  elsif command = 'link_repo' then
    if my_role <> 'Builder' then raise exception 'Only the builder can link a GitHub repository.'; end if;
    if repo is not null and repo !~ '^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}$' then
      raise exception 'Enter a repository as owner/name.';
    end if;
    if repo is not distinct from target.github_repo then return; end if;
    update public.topics set github_repo = repo where id = topic;
    event_text := case when repo is null then 'Unlinked the GitHub repository.' else 'Linked GitHub repository ' || repo || '.' end;

  elsif command = 'link_preview' then
    if my_role <> 'Builder' then raise exception 'Only the builder can link a preview.'; end if;
    select * into item from public.acceptance_checks
      where id = public.parse_id(payload->>'check') and topic_id = topic for update;
    if not found then raise exception 'Choose a deliverable from this topic.'; end if;
    if link is not null and not public.is_web_link(link) then
      raise exception 'Enter a full preview link beginning with https:// or http://.';
    end if;
    update public.acceptance_checks set preview_url = link, preview_set_at = case when link is null then null else now() end,
      updated_at = now() where id = item.id;
    if link is null then
      event_text := 'Removed the preview link for ' || item.deliverable || '.';
    else
      event_text := 'Linked a preview for ' || item.deliverable || ': ' || link;
      if pending.id is null then
        update public.topics set waiting_role = 'Client',
          waiting_reason = left('Run the acceptance check for ' || item.deliverable, 240) where id = topic;
      end if;
    end if;

  else
    raise exception 'Unknown topic action.';
  end if;

  insert into public.topic_events(topic_id, author_id, author_role, kind, body) values (topic, actor, my_role, 'Update', event_text);
  if follow_up is not null then
    insert into public.topic_events(topic_id, author_id, author_role, kind, body) values (topic, actor, my_role, 'Update', follow_up);
  end if;
end $$;
revoke all on function public.coordinate_topic(uuid, text, jsonb) from public, anon;
grant execute on function public.coordinate_topic(uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Client acceptance results with evidence
-- ---------------------------------------------------------------------------------------------
create or replace function public.record_check_result(topic uuid, acceptance bigint, outcome text, evidence text default '',
  evidence_url text default null, materials jsonb default '[]', as_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  target public.topics := public.open_member_topic(topic);
  my_role text := public.topic_role(target, actor, as_role);
  item public.acceptance_checks;
  note text := trim(coalesce(evidence, ''));
  link text := nullif(trim(evidence_url), '');
  clean jsonb;
  pending_id bigint;
  event_id bigint;
  label text;
begin
  if my_role <> 'Client' then raise exception 'The client records acceptance results.'; end if;
  select * into item from public.acceptance_checks where id = acceptance and topic_id = topic for update;
  if not found then raise exception 'Choose a deliverable from this topic.'; end if;
  if outcome is null or outcome not in ('passed','failed','blocked') then raise exception 'Choose passed, failed or blocked.'; end if;
  if length(note) > 2000 then raise exception 'Keep the evidence to 2,000 characters.'; end if;
  if link is not null and not public.is_web_link(link) then raise exception 'Enter a full evidence link beginning with https:// or http://.'; end if;
  clean := public.clean_materials(topic, actor, coalesce(materials, '[]'));
  if note = '' and link is null and jsonb_array_length(clean) = 0 then
    raise exception 'Describe what you saw, or attach a screenshot or link as evidence.';
  end if;
  if link is not null then clean := clean || jsonb_build_array(jsonb_build_object('kind', 'link', 'url', link)); end if;
  if jsonb_array_length(clean) > 5 then raise exception 'Attach up to five items'; end if;

  label := case outcome when 'passed' then 'Passed' when 'failed' then 'Failed' else 'Blocked' end;
  insert into public.topic_events(topic_id, author_id, author_role, kind, body, attachments)
    values (topic, actor, my_role, 'Update',
      'Acceptance check ' || lower(label) || ' for ' || item.deliverable || case when note = '' then '.' else ': ' || note end, clean)
    returning id into event_id;
  insert into public.check_results(check_id, topic_id, revision_id, event_id, outcome, evidence, evidence_url, preview_url, recorded_by, recorded_role)
    values (item.id, topic, item.revision_id, event_id, outcome, note, link, item.preview_url, actor, my_role);
  update public.acceptance_checks set status = outcome, updated_at = now() where id = item.id;

  select id into pending_id from public.scope_revisions where topic_id = topic and status = 'pending';
  if pending_id is null then
    if outcome = 'passed' then
      update public.topics set waiting_role = null, waiting_reason = null where id = topic and waiting_role = 'Client';
    else
      update public.topics set waiting_role = 'Builder',
        waiting_reason = left(case when outcome = 'failed' then 'Fix ' || item.deliverable || ' so it passes its check'
                                   else 'Unblock the check for ' || item.deliverable end, 240)
      where id = topic;
    end if;
  end if;
end $$;
revoke all on function public.record_check_result(uuid, bigint, text, text, text, jsonb, text) from public, anon;
grant execute on function public.record_check_result(uuid, bigint, text, text, text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- GitHub issues from approved scope. The server claims a revision, creates the issue with the
-- builder's GitHub token, then records the link. Repeat requests return the saved link.
-- ---------------------------------------------------------------------------------------------
create or replace function public.claim_revision_issue(revision bigint, as_role text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  rev public.scope_revisions;
  target public.topics;
  item public.acceptance_checks;
begin
  select * into rev from public.scope_revisions where id = revision;
  if not found then raise exception 'This scope revision is unavailable.'; end if;
  target := public.open_member_topic(rev.topic_id);
  if public.topic_role(target, actor, as_role) <> 'Builder' then raise exception 'Only the builder can create the GitHub issue.'; end if;
  select * into rev from public.scope_revisions where id = revision for update;
  if rev.status <> 'approved' then raise exception 'Create an issue from an approved revision.'; end if;
  if rev.issue_url is not null then
    return jsonb_build_object('status', 'existing', 'url', rev.issue_url, 'number', rev.issue_number, 'repo', rev.issue_repo);
  end if;
  if target.github_repo is null then raise exception 'Link a GitHub repository to this topic first.'; end if;
  if rev.issue_claimed_at is not null and rev.issue_claimed_at > now() - interval '2 minutes' then
    raise exception 'This issue is already being created. Try again in a moment.';
  end if;
  update public.scope_revisions set issue_claimed_at = now(), issue_claimed_by = actor, issue_repo = target.github_repo
    where id = rev.id;
  select * into item from public.acceptance_checks
    where topic_id = target.id and deliverable_key = public.deliverable_key(rev.deliverable);
  return jsonb_build_object(
    'status', 'claimed', 'repo', target.github_repo, 'topic', target.id, 'title', target.title,
    'revision', rev.id, 'summary', rev.summary, 'deliverable', rev.deliverable, 'brief', rev.brief,
    'acceptance', coalesce(rev.acceptance_check, item.criteria), 'github_ref', rev.github_ref,
    'launch', rev.launch_on, 'dependency', rev.dependency_on, 'approved_at', rev.resolved_at,
    'preview', item.preview_url
  );
end $$;

create or replace function public.record_revision_issue(revision bigint, url text, issue integer, as_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  rev public.scope_revisions;
  target public.topics;
begin
  select * into rev from public.scope_revisions where id = revision;
  if not found then raise exception 'This scope revision is unavailable.'; end if;
  target := public.open_member_topic(rev.topic_id);
  if public.topic_role(target, actor, as_role) <> 'Builder' then raise exception 'Only the builder can create the GitHub issue.'; end if;
  select * into rev from public.scope_revisions where id = revision for update;
  if rev.issue_url is not null then return; end if;
  if rev.issue_claimed_by is distinct from actor or rev.issue_repo is null then raise exception 'Start creating the issue again.'; end if;
  if issue is null or issue < 1 or lower(url) <> lower('https://github.com/' || rev.issue_repo || '/issues/' || issue) then
    raise exception 'The issue link does not match the linked repository.';
  end if;
  update public.scope_revisions set issue_url = url, issue_number = issue, issue_claimed_at = null where id = rev.id;
  insert into public.topic_events(topic_id, author_id, author_role, kind, body, attachments)
    values (rev.topic_id, actor, 'Builder', 'Update', 'Created GitHub issue #' || issue || ' for approved scope: ' || rev.summary,
      jsonb_build_array(jsonb_build_object('kind', 'link', 'url', url)));
end $$;

create or replace function public.release_revision_issue(revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.scope_revisions set issue_claimed_at = null
    where id = revision and issue_url is null and issue_claimed_by = auth.uid();
end $$;

revoke all on function public.claim_revision_issue(bigint, text) from public, anon;
revoke all on function public.record_revision_issue(bigint, text, integer, text) from public, anon;
revoke all on function public.release_revision_issue(bigint) from public, anon;
grant execute on function public.claim_revision_issue(bigint, text) to authenticated;
grant execute on function public.record_revision_issue(bigint, text, integer, text) to authenticated;
grant execute on function public.release_revision_issue(bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
