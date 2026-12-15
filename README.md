# BriefReady

BriefReady helps freelancers and their clients turn an informal request into a clear brief, agree on scope changes, and verify the delivered work against that agreement. Built by [Ujjval Dubey](https://github.com/UjjvxL).

[Open BriefReady](https://briefready-eta.vercel.app/) · [Try Launch Rehearsal](https://briefready-eta.vercel.app/app?example=booking) · [Open Shared Threads](https://briefready-eta.vercel.app/threads) · [Watch the walkthrough](https://briefready-eta.vercel.app/walkthrough)

New to BriefReady? The [narrated walkthrough](https://briefready-eta.vercel.app/walkthrough) follows one project through every step, with captions and chapters.

## The journey

1. **Draft the brief.** Paste a request, or dictate it in English or Hindi. BriefReady separates confirmed requirements from unclear wording and missing details, and suggests questions for the client. Every item keeps its original quote.
2. **Rehearse the decision.** Compare two ways to build something and see whether each option's dependency arrives before the launch date.
3. **Review the client's reply and hand off.** Preview what a reply changes before you apply it, then copy the brief or bring it into a shared topic.
4. **Agree on scope in Shared Threads.** The client and builder share a private topic. Either side proposes a scope change with an acceptance check. The other side approves it or requests changes, from the thread or from a mobile decision page shared over WhatsApp or Instagram.
5. **Deliver and verify.** The builder creates a GitHub issue from the approved revision. They link a preview, and the client records whether the acceptance check passed. Approving another change to that deliverable sends its check back to *Needs retest*.

The studio and sample thread work without an account. Shared Threads needs a Google sign-in.

### Check the three Round 3 features yourself (one Google account)

1. Open [Shared Threads](https://briefready-eta.vercel.app/threads), sign in with Google and choose **Try a practice topic**. In a practice topic you act as both client and builder, and the **Acting as** switch changes roles.
2. As the builder, send a message that contains a GitHub issue link, then choose **Use in scope review**. The link is prefilled. Add a deliverable and an acceptance check, then choose **Send for review**.
3. Choose **Share for review**, then WhatsApp, Instagram DM or Copy link. Open the decision link, switch to **Client** and approve the revision. The GitHub reference appears on the revision.
4. Switch back to **Builder**. Open the **GitHub** tab, connect GitHub and pick a repository. On the agreed brief, choose **Create GitHub issue**, review the preview and create it. Choosing it again opens the same saved issue.
5. In the **Checks** tab, link a preview. Switch to **Client** and record a result with evidence.
6. Propose a change to the same deliverable and approve it from the other role. The check returns to **Needs retest**.

With two Google accounts, invite the second account instead of using a practice topic. [docs/ROUND3.md](docs/ROUND3.md) lists what each step proves.

## Run locally

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Draft Studio, Launch Rehearsal and the handoff work with no configuration. Drafts stay in the current tab's session storage.

To enable optional services, copy [.env.example](.env.example) to `.env.local` and restart the dev server.

### Shared Threads with a local database (Docker)

```sh
npx supabase@3 start   # uses supabase/config.jsonc and takes a few minutes the first time
npm run db:local       # applies the schema and prints the two NEXT_PUBLIC_SUPABASE_* values
```

Put the printed values in `.env.local`. Google sign-in also needs a Google provider in `supabase/config.jsonc`.

To try it without setting up Google, run `npm run demo:local`. It builds and starts the app on port 3000, then opens two signed-in Chrome windows, a builder and a phone-sized client. GitHub is a stand-in unless `.env.local` has `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. In that case it uses real GitHub, and the OAuth App needs `http://127.0.0.1:3000/api/github/callback` as a redirect URL.

### Shared Threads on Supabase (production)

1. In the Supabase SQL editor, run these scripts in order: [threads.sql](supabase/threads.sql), [thread-attachments.sql](supabase/thread-attachments.sql), [topic-coordination.sql](supabase/topic-coordination.sql), then [delivery.sql](supabase/delivery.sql). `delivery.sql` is safe to run again and keeps existing data.
2. Create a Google OAuth web client. Add your app origin to its JavaScript origins and the Supabase callback URL to its redirect URIs. Enable Google in Supabase Auth with that client's credentials.
3. In Supabase Auth, set the Site URL and allow `<your origin>/threads` as a redirect URL. Add `http://localhost:3000/threads` for development. Decision links sign in through `/threads`, so they need no other redirect URL.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

### Connect GitHub

1. On GitHub, open **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set the homepage URL to your origin and the redirect (callback) URL to `<your origin>/api/github/callback`. For development, add `http://localhost:3000/api/github/callback` as a second redirect URL. If GitHub offers **Expire user access tokens**, untick it; otherwise builders must reconnect every 8 hours.
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. You can also set `GITHUB_TOKEN_SECRET`, a separate random string that encrypts the GitHub cookie.

BriefReady requests `public_repo`, or `repo` when the builder ticks **Include private repositories**. The token is stored only in an encrypted, httpOnly cookie in the builder's browser, never in the database. Disconnecting revokes it.

### Optional AI extraction

Set `OPENAI_API_KEY` server-side and optionally `OPENAI_MODEL`. The public app drafts in the browser. Before enabling a provider on a public deployment, protect the endpoint and set request and spending limits.

## Test

```sh
npm test            # 31 unit, route and database tests (database tests run real Postgres in-process)
npm run typecheck
npm run build
npm run test:e2e    # 16 journeys in Chrome; needs Docker, Google Chrome and `npx supabase@3 start`
```

`npm run test:e2e` applies the schema to the local stack, builds the app against it, and starts the app with a mock GitHub server. It then drives both participants through every journey. [docs/TESTING.md](docs/TESTING.md) covers what each layer checks and what testing found.

## Deploy

Deploy as a Next.js project on Vercel, or run `npm run start` after `npm run build` on any Node.js host. Set the environment variables above before building, because the `NEXT_PUBLIC_*` values are compiled into the client.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/FEATURES.md](docs/FEATURES.md) | Complete feature list |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technical architecture and implementation summary |
| [docs/ROUND3.md](docs/ROUND3.md) | Improvements completed after Round 2, including the three committed features |
| [docs/TESTING.md](docs/TESTING.md) | How BriefReady is tested and what testing fixed |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Future plan and known limits |
| [PRODUCT.md](PRODUCT.md) | Product direction and competitor review |
| [extension/README.md](extension/README.md) | The Send to BriefReady Chrome extension |
