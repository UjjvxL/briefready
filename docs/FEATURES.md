# Feature list

Features marked **New** were added after Round 2. [ROUND3.md](ROUND3.md) describes them in detail.

## Draft Studio (no account)

- Paste a client request or dictate it. Dictation supports English and Hindi in browsers with speech recognition.
- Browser-based drafting splits the request into items. Each item keeps the exact quote it came from.
  - Requests become **confirmed** deliverables.
  - Hedged, vague or either/or wording becomes **unclear**.
  - Missing essentials, such as a deadline, become **missing**.
- **New:** Hindi requests, in Devanagari or common romanised Hindi, get the same review as English: needs, maybes, vague wording, dates, exclusions and budget limits.
- Suggested client questions, ordered by priority (launch first).
- Nothing counts as confirmed until you review it. You can edit, confirm or remove every item.
- The draft survives a page refresh, held in session storage for that tab. Opening a step without a draft explains how to start one.
- Optional server-side drafting with OpenAI Structured Outputs, validated with Zod and checked against the original quotes.

## Launch Rehearsal

- **Booking example:** two ways to add booking. Interactive visitor previews show each one, and dependency dates are compared with the launch.
- **Any project:** enter two options, the dependency each needs, and expected dates. BriefReady shows which one fits the launch and never invents dates.
- A copyable decision card for the client conversation.

## Reply review and handoff

- Paste the client's reply, or use the sample reply, to preview what changes before you apply it.
- **Approve and apply** records the decision. The handoff check stays pending until it is actually verified.
- Copy the brief as plain text, or insert the handoff into a Shared Threads message.

## Shared Threads (Google sign-in)

- Private topics between two people: the owner and one invited Google account. Postgres row-level security enforces this.
- **New: practice topics.** One account plays both roles, and an **Acting as** switch changes between Client and Builder. Judges and first-time users can try the whole flow alone.
- **New: chat-style conversation.** Only the messages scroll and the message box stays in view. New messages scroll into view while you are at the bottom; if you have scrolled up, a **new messages** button appears instead.
- Scope decisions, GitHub issues, preview links and check results appear as short activity lines, with day markers between days.
- Request, Reply and Update messages, with a 16,000-character limit and a ⌘/Ctrl + Enter shortcut.
- Up to five attachments per message (files up to 6 MB, or links), stored in private Supabase Storage.
- Dictation in the composer.
- Inbox search and filters (All, Your turn, Open, Closed), plus copyable topic links.
- **Next step:** assign who is up next and why. "Your turn" shows in the inbox.
- Closing a topic keeps its full history and blocks new changes.
- Updates arrive by polling every 4 seconds, which pauses while the tab is hidden. A banner says when the connection drops, and it clears itself on recovery.

## Scope review

- Propose a scope revision from scratch, or from any message with **Use in scope review**.
- A revision holds:
  - the change, the affected deliverable and the proposed brief
  - **New:** an acceptance check
  - launch and dependency dates, with "fits / days late" feedback
  - **New:** an optional GitHub issue or pull request link
- Compare the proposal side by side with the last agreed brief.
- The other role approves or requests changes, and the proposer can withdraw. The role that proposed a change can't approve it, even in a practice topic.
- Revision history keeps every proposal and its outcome.

## New: sharing and the mobile decision page

- **Share for review** sends one exact revision:
  - **WhatsApp:** opens a chat with the message filled in.
  - **Instagram DM:** copies the message and opens the Instagram inbox. Instagram has no way to prefill a DM.
  - **Copy link**, or the device's own share sheet.
- The message names the topic, the change, the deliverable and the launch impact, and links to `/decision?topic=…&revision=…`.
- The **decision page** is built for phones:
  - It shows the proposed scope, acceptance check, GitHub reference, previous agreement and source message.
  - **Approve** and **Request changes** stay within thumb reach.
- Signing in from a decision link returns to the same decision.
- Clear states for an incomplete link, a wrong account ("isn't available"), being offline (with Try again), an already-resolved revision, and a newer approved revision.

## New: GitHub

- Link a GitHub issue or pull request to a revision. It shows as a chip on the revision in the thread and on the decision page.
- The builder connects GitHub (OAuth) and links one repository per topic, either from a list of repositories with issues enabled or by typing `owner/name`.
- **Create GitHub issue** previews the exact title and body first. The body includes:
  - the approved scope
  - the acceptance check as a checklist
  - dates
  - the preview and related PR or issue
  - a link back to the decision
- The issue link is saved on the revision, and both participants see it. Later clicks, other tabs and repeated requests reuse it, so a duplicate issue is never created.
- Clear messages when GitHub isn't configured, the account isn't connected, the token expired, or the repository is missing or private without access.

## New: acceptance checks and client verification

- Approving a revision creates one acceptance check per deliverable. Deliverables are matched without regard to case or spacing.
- The builder links a preview to each check.
- The client records **Passed**, **Failed** or **Blocked**, with evidence: a note, a screenshot or file, or a link.
- Failed or blocked results put the builder up next ("Fix … so it passes its check"). A passed result clears the client's step.
- Approving a later change to the same deliverable returns its check to **Needs retest** and explains which change caused it. Earlier results stay, labelled *Earlier scope*.
- Status chips in the topic header: "N checks need retest", "failing" and "All checks passed".

## Capture and help

- **Send to BriefReady for Chrome:** send selected text from any page to a review tab, then into Draft Studio or a shared topic.
- **BriefReady Help** (floating briefcase):
  - product answers, including the new sharing, GitHub, checks and practice topics
  - percentage and pricing arithmetic
  - Wikipedia lookups on request
  - on-device answers and reply drafting where Chrome supports them

## Landing page

- A copper thread winds itself into a ball while the page loads and, as the visitor scrolls, unwinds into one straight line: one thread from the first message to the last check (WebGL, loaded on demand). Without WebGL it is drawn flat; with reduced motion the finished ball is drawn once.
- "How it works" pins while a 3D phone shows the client's side of each step: the chat with the brief link, the scope change to approve, the approval and the check that went back to Needs retest. Without WebGL or with reduced motion the same steps are plain frames: the drafted brief, the decision sheet and the acceptance check.
- A band of things clients say, the features with a preview that follows the pointer, and a footer with a switch that turns motion off or on for the page.

## Quality

- Responsive from phones to desktop.
- Keyboard and screen-reader labels, plus a skip link.
- Respects reduced-motion preferences.
- The privacy page covers what is stored, what goes to GitHub, and how the GitHub token is kept.
