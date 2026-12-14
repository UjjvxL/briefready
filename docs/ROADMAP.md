# Roadmap

BriefReady now covers the full path from a client's message to a verified delivery. Next, it should reach people where they already are, and do more of the follow-up for them.

## Next: pilot-ready (1–2 months)

1. **Notifications when it's your turn.** Send an email, and later a WhatsApp Business message, when a decision, a retest or a fix is waiting. Today the share link and the in-app "Your turn" filter do this job.
2. **Sign-in without Google.** Add email magic links, so clients without a Google account can open a decision link.
3. **Realtime updates.** Replace 4–6 second polling with Supabase Realtime subscriptions, keeping polling as the fallback.
4. **Pilot with freelancers.** Run 10–15 real client projects, measure time from request to approved scope and how often retests happen, and fix what people trip over.

## Then: closer to the work (3–6 months)

1. **GitHub App instead of an OAuth App.** Install it per organisation or repository with fine-grained permissions, and keep the connection across devices. Today the token is a 7-day cookie in one browser.
2. **Two-way GitHub sync.** When the linked issue closes or its pull request merges, mark the check ready to test. Show the issue state in BriefReady.
3. **Automatic previews.** Pick up Vercel or Netlify preview URLs from the pull request, so the builder doesn't paste them.
4. **The client's language.** Show suggested questions and the share message in Hindi when the request was in Hindi, then add more Indian languages.

## Later: teams and money

1. **More than two participants.** Agency teams, several reviewers on the client side, and approval rules such as "any one of" or "all of".
2. **Signed scope record.** Export the agreed brief, its revisions and check results as a PDF for invoices and disputes.
3. **Milestone payments tied to passed checks.** Release or request payment when the client passes a deliverable's check.

## Known limits today

- A topic has exactly two people (or one, in a practice topic).
- Each topic links one GitHub repository. The GitHub connection lives in one browser, so the builder connects again on another device.
- Instagram can't prefill a message, so BriefReady copies it and opens the inbox, and the builder pastes it.
- Decision links require signing in with the invited Google account. That keeps scope private, but it is one extra step for clients.
- Updates arrive by polling every few seconds rather than instantly.
