# Architecture and implementation

BriefReady is one Next.js app. Draft Studio runs entirely in the browser. Shared Threads talks to Supabase (Auth, Postgres, Storage) straight from the browser, under row-level security. A small set of Node route handlers covers what must stay server-side: the GitHub OAuth secret and token, and optional OpenAI drafting.

```text
Browser (Next.js client components)
 ├─ Draft Studio, Launch Rehearsal, handoff ── lib/local-draft.ts, lib/domain.ts (no network)
 ├─ Shared Threads, /decision ─────────────── supabase-js → Supabase Auth (Google, PKCE)
 │                                                         Postgres RPCs + RLS selects
 │                                                         Storage bucket thread-attachments (private)
 └─ GitHub panel ───────────────────────────── /api/github/* (Node route handlers)
                                                ├─ GitHub OAuth + REST API (token sealed in an httpOnly cookie)
                                                └─ Supabase RPCs, called with the signed-in user's own JWT
```

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript, Zod 4 |
| Data | Supabase Postgres with row-level security. Every write goes through `SECURITY DEFINER` functions with `search_path = ''` |
| Auth | Supabase Auth with Google OAuth (PKCE) |
| Files | Private Supabase Storage bucket, with paths `topic/uploader/uuid` |
| GitHub | GitHub OAuth App plus the REST API, from Node route handlers |
| Tests | `node:test` with Node's TypeScript stripping, PGlite (Postgres in WebAssembly) for SQL, and Playwright-core in Chrome for end-to-end journeys |
| Hosting | Vercel, or any Node.js host |

## Code map

| Path | Responsibility |
| --- | --- |
| `app/landing.tsx`, `app/landing.css`, `app/landing-copy.ts` | Landing page: the fixed stage, story progress from the scroll position (Lenis), captions and progress rail, deep links, the motion switch, and all copy |
| `app/case-scene.ts`, `app/case-textures.ts` | The briefcase story (three.js, loaded on demand): one scene whose case, camera, papers and backdrop are pure functions of story progress, so scrolling back rebuilds each state. The papers are drawn on canvases |
| `app/case-sketch.tsx`, `app/landing-stills.tsx` | Without WebGL or with reduced motion: the drawn case, and each chapter as a plain HTML frame |
| `app/landing-demo.tsx`, `lib/handoff.ts` | The demo, with no account: drafts the visitor's request in the tab with the studio's engine and hands it to Draft Studio at `/app?from=demo`, which asks before replacing a brief |
| `app/landing-features.tsx` | Feature tabs: live controls, or simulations labelled as such that never send anything |
| `app/workspace.tsx`, `lib/local-draft.ts`, `lib/domain.ts` | Draft Studio, Launch Rehearsal, reply review, handoff |
| `app/threads/inbox.tsx` | Topic list, conversation, composer, polling, acting role in practice topics |
| `app/threads/coordination.tsx` | Scope & delivery panel: next step, Scope, Checks and GitHub tabs, proposal form |
| `app/threads/share-revision.tsx`, `lib/share.ts` | Share sheet (WhatsApp, Instagram DM, copy, native share) and the share message |
| `app/decision/page.tsx` | Mobile decision page for one revision |
| `app/threads/github.tsx`, `lib/github.ts` | GitHub panel, issue preview and creation, reference parsing, issue draft |
| `app/threads/acceptance.tsx`, `lib/delivery.ts` | Acceptance check cards, preview and result forms, statuses and roles |
| `app/api/github/*`, `lib/github-server.ts` | OAuth connect and callback, session, repositories, issue creation |
| `lib/supabase-browser.ts` | The shared Supabase client and the Google sign-in that returns to the right page |
| `supabase/*.sql` | Schema, policies and RPCs (apply in the order listed in the README) |

## Data model

Base tables (from Round 2): `topics`, `topic_events` (messages and system updates, with attachments) and `scope_revisions`.

`supabase/delivery.sql` adds the following. It is idempotent and safe to run again.

- **`topics.practice`**: a practice topic invites its own owner, so one account can hold both roles. A new `member_creates` policy allows that only when `practice` is true, and forbids inviting yourself otherwise.
- **`topics.github_repo`**: the one linked repository (`owner/name`).
- **`topic_events.author_role`**: Client or Builder, so practice topics show the correct side of the conversation.
- **`scope_revisions`** gains these columns:
  - `acceptance_check` and `github_ref` (only GitHub issue or PR URLs)
  - `proposed_role` and `resolved_role`
  - the saved issue: `issue_repo`, `issue_number`, `issue_url`
  - a short-lived claim: `issue_claimed_at`, `issue_claimed_by`
- **`acceptance_checks`**: one row per topic and deliverable (unique on `topic_id, deliverable_key`; the key ignores case and spacing). It holds the criteria, the approving revision, the status (`untested`, `passed`, `failed`, `blocked` or `needs_retest`), the preview URL, and the revision that made a retest necessary.
- **`check_results`**: an append-only history of outcomes. Each row has its evidence note or link, the event that carries its attachments, the preview tested, and who recorded it in which role.

Participants can only `select` these tables. Inserts and updates happen inside RPCs.

## Server functions (RPCs)

| Function | Who | What it does |
| --- | --- | --- |
| `record_topic_event` / `post_topic_attachments` | Either participant | Post a message, optionally with files or links validated against Storage |
| `coordinate_topic(topic, command, payload)` | Role-checked per command | `propose`, `approve`, `request_changes`, `withdraw`, `waiting`, `link_repo` (builder), `link_preview` (builder). Approving creates or updates the deliverable's acceptance check and marks it `needs_retest` if it had a result |
| `record_check_result` | Client | Saves Passed/Failed/Blocked. Evidence is required. Updates the check and the next step |
| `claim_revision_issue` | Builder | Returns the saved issue, or claims the revision for 2 minutes and returns the issue source |
| `record_revision_issue` | Builder | Saves the created issue. The URL must match the claimed repository |
| `release_revision_issue` | Builder | Releases a claim after GitHub refuses |

Every function locks the topic row, rejects closed topics and outsiders with friendly messages, and writes an Update event so the conversation records what happened. Internal helpers (`topic_role`, `open_member_topic`, `clean_materials`, …) are not callable by signed-in users.

**Roles.** The person who creates a topic chooses their role, Builder or Client (`owner_role`), and the invited person takes the other one. In a practice topic, the role sent with each call (`as_role`) is honoured. In a normal topic it is ignored. Approval checks compare roles, not user IDs, so the proposing role can never approve its own revision, even when acting alone.

## GitHub flow

1. **Connect.** `GET /api/github/connect` sets a sealed, 10-minute state cookie and redirects to GitHub's authorize page. It asks for `public_repo`, or `repo` when private repositories are included.
2. **Callback.** `GET /api/github/callback` checks the state, exchanges the code, and reads `/user`. It then stores `{token, login, scope}` sealed with AES-GCM in an httpOnly, SameSite=Lax cookie scoped to `/api/github`, for up to 7 days. The token never reaches page JavaScript or the database. Redirects use the browser's host (`siteOrigin`), so cookies set on one host are read on the same host.
3. **Repositories.** `GET /api/github/repos` lists the repositories the builder can push to, with issues enabled and not archived.
4. **Create an issue.** `POST /api/github/issue {revision}` runs these steps with the user's Supabase JWT:
   1. `claim_revision_issue`. If an issue is already saved, return it (`existing: true`).
   2. Build the title and body with `issueDraft()`. This is the same function the preview uses, so what you see is what is sent.
   3. Create the issue on GitHub.
   4. On success, call `record_revision_issue`. On a GitHub error, call `release_revision_issue` and turn 401, 403, 404, 410 and 422 into instructions the builder can act on.
5. **Disconnect.** `DELETE /api/github/session` revokes the token at GitHub and clears the cookie.

The database claim makes creation idempotent across double clicks, several tabs and retries. A second request during the claim window is told the issue is already being created.

## Sharing and decisions

`shareMessage()` builds one plain-text message for every channel. WhatsApp uses `wa.me/?text=`. Instagram has no prefill API, so the message is copied first and then the inbox opens.

The decision page reads the topic, revision, baseline, acceptance check and source message with the visitor's own session, so RLS decides who can see it. A signed-out visitor signs in through `/threads`, which already has the only allowed redirect URL. The original decision path is kept in session storage and restored after sign-in. While the revision is pending, the page polls every 6 seconds so a decision made elsewhere shows up.

## Reliability measures

- Every action button is disabled while its request runs. The composer also has a re-entry guard, and the database rejects double approvals and duplicate issues.
- Polling is incremental (by event id), never overlaps, pauses in hidden tabs, and recovers from errors with a visible "Connection lost. Retrying…" banner.
- Uploads are removed again if the message or result that referenced them fails.
- Each refusal from the database or GitHub becomes a sentence that tells the person what to do.
- State lives in the URL (`?topic=`, `/decision?topic=&revision=`) and in the database, so a refresh restores the same view.
