# Testing

BriefReady is tested in three layers. All of them run locally from a fresh clone.

| Layer | Command | What it runs | Result |
| --- | --- | --- | --- |
| Unit and route | `npm test` | Drafting, decisions, the extraction route, help, GitHub helpers and routes (with a stubbed GitHub and Supabase) | 18 tests pass |
| Database | `npm test` (same run) | All four SQL files on real Postgres (PGlite) with Supabase-style roles, RLS and storage stubs | 11 tests pass |
| End-to-end | `npm run test:e2e` | Real Chrome against the built app, a local Supabase stack, and a mock GitHub server | 16 journeys pass |

`npm run typecheck` and `npm run build` are clean.

## Unit, route and database tests

`tests/*.test.ts` run with `node:test` and Node's built-in TypeScript support. They need no services.

- **`database.test.ts`** loads the migrations into PGlite and calls RPCs as different signed-in users:
  - outsiders can't read topics
  - internal helpers can't be called
  - practice topics behave correctly
  - proposals need an acceptance check and a valid GitHub link
  - you can't approve your own proposal or approve twice
  - checks are created, and a change marks them **needs retest**
  - only the builder links previews, and only the client records results, always with evidence
  - evidence files must be the client's own uploads
  - GitHub issue claim, save, reuse and release
  - closed topics reject everything
  - re-running `delivery.sql` keeps data
- **`github.test.ts`**:
  - link parsing and the issue draft
  - the WhatsApp message
  - cookie encryption and tamper detection
  - safe return paths and the browser-host origin
  - OAuth state checking
  - one issue per revision across repeated requests
  - claim release when GitHub refuses
  - unsigned requests are rejected
- **`local-and-decision.test.ts`**, **`domain.test.ts`**, **`extract-route.test.ts`**, **`help-math.test.ts`**: drafting (now including Hindi), rehearsal rules, the reply preview, session restore, the extraction schema and the help assistant.

## End-to-end journeys

Prerequisites: Docker, Google Chrome, and a running local stack.

```sh
npx supabase@3 start
npm run test:e2e
```

`tests/e2e/run.mjs` does the following:

1. Applies the schema with `npm run db:local`.
2. Builds the app against the local stack.
3. Starts the app on port 3100, with GitHub pointed at `tests/e2e/mock-github.mjs`. The mock implements OAuth and issue creation, and refuses a `no-access` repository.
4. Runs `tests/e2e/journeys.mjs`.

The journeys create fresh test users through the Supabase admin API, so a run never depends on earlier data. Screenshots go to `test-results/e2e/`. Set `E2E_HEADED=1` to watch, or `E2E_SKIP_BUILD=1` to reuse the last build.

| # | Journey | Main checks |
| --- | --- | --- |
| 1 | Judge demo in Draft Studio | Booking rehearsal → reply review → apply. The handoff check stays pending and the missing URL stays open |
| 2 | Fresh request | Empty or whitespace input is blocked, the draft survives a reload, a deep link without a draft explains itself |
| 3 | Two-person topic | Builder invites client; the client sees the topic and message |
| 4 | Commitment 1: share | Propose from a message (GitHub link prefilled). The WhatsApp link carries the decision URL, and Instagram copies the message |
| 5 | Commitment 1: decide | The client opens the decision page on a phone viewport, sees the GitHub reference, and double-taps Approve with no error. Reload shows the result |
| 6 | Decision link safety | An outsider sees "isn't available", an incomplete link is explained, a signed-out visitor is asked to sign in |
| 7 | Commitment 2: connect | Builder connects GitHub through OAuth and picks a repository. Archived repositories are hidden |
| 8 | Commitment 2: one issue | The preview includes the acceptance checklist. A double-clicked create, a reload and a direct repeat API call all return issue #1, and GitHub received exactly one issue |
| 9 | Commitment 3: verify | Builder links a preview, and the client records Passed with evidence |
| 10 | Commitment 3: retest | The client proposes a change to "booking page" (different case). Once approved, the check shows Needs retest, the reason, and the earlier result labelled *Earlier scope* |
| 11 | Failed retest | A result without evidence can't be saved. A failed result with a screenshot puts the builder up next, and the builder sees the screenshot |
| 12 | GitHub refusal | An inaccessible repository gives a clear message, records no issue and releases the claim. Relinking and retrying creates exactly one issue |
| 13 | Repeats and bad input | Double-clicked Create topic, Send message and Send for review each act once. A non-GitHub link is refused before sending |
| 14 | Connection loss | Going offline shows "Connection lost. Retrying…", which clears on reconnect without a reload |
| 15 | Phone layout | The help button doesn't cover the decision buttons |
| 16 | Practice topic | One account proposes as builder, approves as client, then sees each role's actions on the check |

## What testing found and fixed

| Found by | Problem | Fix |
| --- | --- | --- |
| Journey 7 | GitHub sign-in reported "expired". The callback redirected to the server's bind host (`localhost`) instead of the host in the browser, so the state cookie wasn't sent | Redirects and the callback URL now use the request's Host / X-Forwarded-Host (`siteOrigin`), covered by a unit test |
| Journey 15 | On phones, the floating help button covered **Request changes** on the decision page | The help button rises above the sticky decision buttons |
| Journey 10 | A later proposal typed in lowercase renamed the check card ("booking page") | A check keeps its first spelling, and the retest message uses it |
| Journey 11 | The builder couldn't see the failing screenshot without expanding a collapsed history | The latest result is always shown, and only earlier results fold away |
| Screenshot review | The decision page showed an empty "Previously agreed" box for a first brief | It now says this is the first brief, and offers **Compare** only when there is an earlier agreement |
| Database tests | Optional preview and evidence links were rejected when empty | The checks allow null and still validate real links |
| Code review | A failed poll could stop updates, and resuming a tab could start overlapping polls | Polls recover from errors and never overlap |
| Help test | "Can I test alone?" and "I only have one Google account" got the wrong answer | The help assistant now points them to practice topics |
| Manual check | Hindi dictation was offered, but drafting treated every Hindi line as unclear | Drafting now recognises Hindi cues, covered by a unit test |
