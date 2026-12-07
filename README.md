# BriefReady

Launch Rehearsal is a Round 2 build for CodeAstra India 2026 by Ujjval Dubey, Team Single Thread. BriefReady helps freelancers turn a client message into an editable brief and work through a booking decision before they commit to a launch date.

## Run locally

Use Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000` for the landing page or `http://localhost:3000/app` to go straight to the workspace. Paste a request and choose **Build draft** to generate a draft in the browser. The booking example, editor, comparisons, and copyable brief also work without credentials.

For optional AI extraction, copy `.env.example` to `.env.local` and set `OPENAI_API_KEY`. `OPENAI_MODEL` has a default and can be overridden. Restart the server after updating the environment. For a public deployment, keep provider-backed drafting disabled until you have request and spend controls in place. The browser-local draft remains available.

## Deploy a judge demo

Import the source into Vercel as a Next.js project. Use `briefready` as the root directory if it is inside a larger repository. If you use the source ZIP as the repository root, use that root directly. Leave `OPENAI_API_KEY` unset for the public build with browser-local drafting. Open the deployment in a private window and try both a fresh pasted request and the walkthrough below before sharing it. A deployment with live extraction needs an OpenAI API project/key and protected access or request and spend controls. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)

On a Node.js host, install the locked dependencies, then run `npm run build` and `npm run start`. Use a server deployment because live extraction is a server route. [Next.js deployment guide](https://nextjs.org/docs/app/getting-started/deploying)

## Demo in about a minute

1. Click **Try the booking example**. Review a confirmed deadline, an unresolved booking decision, and the missing link. Highlight a source quote to check the evidence.
2. Click **Rehearse launch**. Try **Book now** on both paths. One previews the handoff to an external provider. In the other, select a sample appointment time. The existing booking page depends on a link arriving Dec 14, three days after the Dec 11 deadline. The on-site path depends on availability and confirmation setup, whose date is still open.
3. Use **Copy decision card** to bring both options and their dates back to the client. Go to **Review & hand off**, click **Use sample reply**, and preview changes. The client chooses the external page and moves the expected link date to Dec 10.
4. Click **Approve and apply**. The date conflict clears and the actual URL stays missing. Copy the revised brief with the pending mobile check.

## How it works

- `app/landing.tsx` uses Lenis for desktop scroll and GSAP with ScrollTrigger for the opening motion and copper pour. Vanta Fog loads only for the visible rehearsal section on a large, fine-pointer display with motion and WebGL available.
- The silk bend, flashlight, and glass reveal are BriefReady implementations informed by the shared reels and React Bits’ [Silk](https://reactbits.dev/backgrounds/silk) and [Spotlight Card](https://reactbits.dev/components/spotlight-card) examples. The original silk background was generated for this app and compressed to WebP. Fraunces and Manrope are served locally through Fontsource.
- The workspace keeps its own route and uses shorter animations for stage changes, quote highlights, deadlines, and reply previews. The website respects the operating system’s reduced-motion setting.
- `app/workspace.tsx` powers four workspace routes: Request, Brief, Rehearsal, and Handoff. `app/booking-rehearsal.tsx` contains both visitor previews. Drafts and unsent input stay in session storage as you navigate or reload in the same tab.
- `app/api/extract/route.ts` accepts a client message. The optional server-side OpenAI call returns schema-shaped suggestions. Zod validates the response and the app checks that cited quotes are literal substrings. Users still review whether each quote supports the requirement.
- `lib/domain.ts` holds the deterministic booking rules and brief export. A dependency is late only for the option that needs it. Taking a reply through approval updates the booking choice or link date without changing unrelated items.
- `lib/local-draft.ts` builds a conservative first pass from the pasted text in the browser. It uses rules for common English request patterns and keeps candidate quotes verbatim. Review and edit the result, especially for other languages or complex requests.
- `lib/sample.ts` provides the synthetic booking walkthrough. For a different project, **Compare two options** lets you specify each option’s work, dependency, expected date, and handoff check.
- `lib/session.ts` validates saved browser data and opens drafts from the previous version.

## Verify

```sh
npm test
npm run typecheck
npm run build
```

The production build, type check, and eight automated tests passed. Chromium passed the booking demo and a fresh contact-form project at 320px, 390px, and 1280px, including the no-key draft, source quotes, dates, reply approval, and checklist export. Clipboard copy and a simulated extraction failure were checked on desktop. The booking page and example slots are simulations. A real-provider test requires a configured OpenAI API key.

The landing was checked at 390px and 1440px. Browser checks covered the flashlight, pointer-bent sheet, scroll progress, shatter/reset, and the link into the live booking example. The reduced-motion pass checked that the same outcome is available without smooth scrolling, the shatter animation, or Vanta.

## Contributions and provenance

The Round 1 proposal, static walkthrough, and BriefReady logo informed this build. The Round 2 app is a separate implementation in this folder. OpenAI Codex assisted with implementation, drafting, and verification. The walkthrough uses synthetic data. Record actual participant feedback and any added third-party assets or services as the build progresses.

See [Product direction](PRODUCT.md) for the competitor review, completed Round 2 scope, and planned Round 3 improvements.

## Feedback session

Ask a few freelancers or builders to run the sample without coaching. Ask what blocks launch, what they would ask the client next, and what still needs checking after the reply. Note where they hesitate. If they want to try their own example, ask them to remove client names and private details first.

### Shared threads with Google sign-in

1. Apply `supabase/threads.sql` once in the project's SQL editor, then `supabase/thread-attachments.sql` and `supabase/topic-coordination.sql`. Apply any missing migrations before deploying the updated UI.
2. Create a Google OAuth web client. Add the deployed app origin to Authorized JavaScript origins and the Supabase Google provider callback to Authorized redirect URIs.
3. Enable Google in Supabase Auth and enter the client credentials there. Set the production Site URL and allow its exact `/threads` redirect URL. Add localhost origins and redirect URLs separately for development.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the app and rebuild. Keep the Google client secret in Supabase.


Open /threads with two distinct verified accounts in separate browser profiles. Create a topic using the second account's email. Both accounts can send requests, replies and work updates. The inbox refreshes every four seconds. Closing preserves the history and prevents further posts. Participation is attached to the invited mailbox. Participants share the sign-in link themselves. Dictation uses browser speech recognition where supported and inserts editable text before sending.

**Scope & next step** holds the agreed brief, pending revision, and next action. The other participant must review a proposal before it becomes the agreed brief. Use **Your turn** to filter the inbox by assigned actions. Ordinary replies leave assignments in place.

The [Chrome extension](extension/README.md) imports selected text into a review tab. It can be loaded unpacked and requires permission only on the deployed BriefReady origin.

The floating assistant answers product questions, runs calculations locally, and can answer general questions or draft replies through the browser’s Prompt API when the on-device model is available. Without the model, users can explicitly look up a fact on Wikipedia. The assistant requires no API key.
