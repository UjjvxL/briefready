# BriefReady

BriefReady is a workspace for freelancers and clients to turn an informal request into a clear brief, see what could block delivery, and keep scope decisions with the conversation that led to them. Built by [Ujjval Dubey](https://github.com/UjjvxL).

[Open BriefReady](https://briefready-eta.vercel.app/) · [Try Launch Rehearsal](https://briefready-eta.vercel.app/app?example=booking) · [Explore Shared Threads](https://briefready-eta.vercel.app/threads)

## From request to agreement

1. **Draft the brief.** Paste a request or dictate it in English or Hindi on supported browsers. Review confirmed requirements, unclear wording, missing details, and suggested client questions alongside the original message.
2. **Rehearse a decision.** Compare two ways to build something and see how each option’s dependencies affect the launch date. The booking example includes interactive visitor previews. For other projects, enter your own options and checks.
3. **Review the reply and hand off.** Preview what a client reply changes before applying it. Copy the resulting brief, decision, checklist, and pending checks, or bring the handoff into a shared topic.
4. **Keep the conversation in Shared Threads.** A client and builder sign in with Google and share a private topic for requests, replies, and work updates. They can attach files or links, compare proposed scope changes against the last agreement, and see whose turn it is. Closing a topic preserves its history.

The studio and sample thread are available without an account. The booking previews use sample data.

## Capture and work assistance

- **Send to BriefReady for Chrome** brings selected text from a web page into a review tab. Edit it before inserting it into Draft Studio or a shared topic. [Install the unpacked extension](extension/README.md).
- **BriefReady Help** opens from the floating briefcase. It can point you to a feature, calculate a percentage, or look up a fact on Wikipedia when requested. Supported Chrome setups also offer on-device answers and reply drafting.

## Run locally

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) for the landing page or [localhost:3000/app](http://localhost:3000/app) for Draft Studio. Browser-based drafting, rehearsal, and handoff work with the default setup. Drafts are kept in session storage for the current tab.

Copy [.env.example](.env.example) to `.env.local` to enable optional services. Restart the development server after editing it.

### Set up Shared Threads

1. Apply the SQL scripts in Supabase in this order. [Threads](supabase/threads.sql), [attachments](supabase/thread-attachments.sql), then [topic coordination](supabase/topic-coordination.sql).
2. Create a Google OAuth web client. Add the app origin to the authorized JavaScript origins and the Supabase callback to the authorized redirect URIs. Enable Google in Supabase Auth and store the Google client credentials there.
3. Set the Supabase Site URL and allow the app’s exact `/threads` redirect URL. Add the localhost counterpart for development.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. To try private collaboration, create a topic in one browser profile and open its link in another using the invited Google account.

### Enable AI extraction

Set `OPENAI_API_KEY` server-side and optionally set `OPENAI_MODEL`. The public app uses browser-based drafting. Protect the extraction endpoint and configure request and spending limits before enabling provider-backed drafting on a public deployment.

## Implementation

| Area | How it works |
| --- | --- |
| App | Next.js, React, and TypeScript. Zod validates saved drafts and optional model responses. |
| Draft and rehearsal | [Browser drafting](lib/local-draft.ts) preserves candidate quotes. [Domain rules](lib/domain.ts) compare dates for the selected option and build the handoff. |
| Collaboration | Supabase Auth and Postgres restrict access to the two topic participants. Files live in private Supabase Storage. |
| Landing and motion | Lenis, GSAP with ScrollTrigger, and Vanta support the landing effects. The site respects reduced-motion preferences. |
| Browser tools | The Manifest V3 extension sends selected text into the capture view. Dictation and on-device AI use browser APIs where supported. |

## Verify and deploy

```sh
npm test
npm run typecheck
npm run build
```

Deploy as a Next.js project on Vercel, or run `npm run start` after building on a Node.js host. For deployment with Shared Threads, configure the Supabase variables and production redirect URL before building.

[Read the product direction](PRODUCT.md).
