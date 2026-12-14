# Improvements completed after Round 2

In Round 2, BriefReady committed to three improvements. All three are delivered as described, and none was dropped. This round also finished loose ends, hardened reliability, tightened the main journey, and added tests and documentation.

## The three committed improvements

### 1. Connect WhatsApp, Instagram and GitHub

**Committed:** share an exact revision to WhatsApp or copy a ready-to-send Instagram DM, link a GitHub issue or PR as source context, and let the invited client open a mobile decision page to review and respond.

**Delivered:**

- **Share for review** on every pending revision, and **Share** on the agreed brief. WhatsApp opens a chat with the message filled in. Instagram DM copies the message and opens the Instagram inbox, because Instagram can't prefill messages. Copy link and the device share sheet are also offered.
- The message names the topic, the change, the deliverable and the launch impact, and links to that exact revision.
- Each revision has an optional **GitHub issue or pull request** field. If the source message contains a GitHub link, the field is prefilled. Only real issue or PR links are accepted, and they are stored normalised. The reference appears as a chip in the thread and on the decision page.
- `/decision?topic=…&revision=…` is a phone-first page with the proposed scope, acceptance check, GitHub reference, previous agreement and source message. Approve and Request changes stay within thumb reach. Sign-in returns to the same decision, and the wrong account sees "isn't available" instead of the data.

**Judge check:** share a revision link → open it as the invited client → approve or request changes → see the GitHub reference on that revision. This is covered by e2e journeys 4–6.

### 2. Approved scope to GitHub

**Committed:** the builder connects one repository, previews the issue text, and creates a GitHub issue from the approved revision and its acceptance check. The issue link is saved and reused on repeat clicks.

**Delivered:**

- **GitHub** tab: connect with OAuth (public repositories, or private ones too), then pick one repository per topic from a list or by typing `owner/name`. You can change, unlink or disconnect later, and disconnecting revokes the token.
- **Create GitHub issue** on any approved revision opens a preview of the exact title and body:
  - the approved scope and brief
  - the acceptance check as a task-list item
  - the dates
  - the preview link and related PR or issue
  - a link back to the decision
- **Create issue in owner/name** sends that text. The issue number and link are saved on the revision, posted to the conversation, and shown to both participants.
- Repeat clicks, other tabs, reloads and direct API calls return the saved issue. A database claim prevents a duplicate even under a double click. If GitHub refuses (no access, private repository without permission, expired token), the builder gets a specific instruction and can retry.

**Judge check:** approve a change → create its issue → open that same issue again from the decision. This is covered by e2e journeys 7, 8 and 12.

### 3. Preview to client verification

**Committed:** link a preview to the approved deliverable; the client runs its acceptance check and records pass/fail/blocked with evidence. Affected checks are marked for retest after another approved change.

**Delivered:**

- Proposals now require an **acceptance check**. Approving a revision creates that deliverable's check in the **Checks** tab.
- The builder links a preview. The client becomes the next step: "Run the acceptance check for …".
- The client records **Passed**, **Failed** or **Blocked**, with evidence: a note, a screenshot or file, or a link. Failed and blocked results put the builder up next.
- Approving another change to the same deliverable (matched regardless of case or spacing) sets the check to **Needs retest**. The card names the change that caused it, earlier results are labelled *Earlier scope*, and the topic header shows "1 check needs retest".

**Judge check:** record a result → approve a change to that deliverable → see the check return to Needs retest. This is covered by e2e journeys 9–11.

### Making the checks possible for a judge alone

The judge checks above need two people. **Practice topics** let one Google account act as both client and builder, with an **Acting as** switch in the thread and on the decision page. The database still refuses approval from the role that proposed a change, so the rules stay the same. The empty inbox offers **Try a practice topic**, and the help assistant explains it.

## Other improvements

### Loose ends finished

- Hindi dictation existed, but drafting understood only English. Drafting now recognises Hindi and common romanised Hindi cues: needs, maybes, vague wording, dates, exclusions and budget limits.
- The help assistant answers questions about sharing, GitHub, acceptance checks and practice topics. The privacy page now covers the share message, the GitHub token and what is sent to GitHub.

### Reliability

- Double clicks on create, send, propose, approve and create issue each act once. The UI guards each action and the database enforces it.
- Failed uploads are cleaned up, polls recover from errors without overlapping, and losing the connection shows a banner that clears itself.
- Bad input is refused with a reason: empty requests, non-GitHub links, invalid dates, missing evidence, malformed preview links, repositories you can't access.
- Refreshes and shared links restore the same view, because state lives in the URL and the database.
- Incomplete links, signed-out visitors, wrong accounts, closed topics and an unconfigured GitHub each get their own explanation.

### Usability

- A **Scope & delivery** panel with three tabs (Scope, Checks, GitHub) and a "next step" banner. Attention badges and header chips show what needs action.
- The conversation works like a chat app. The page stays still, only the messages scroll, and the message box is always in view. New messages scroll into view when you are at the bottom; if you have scrolled up, a **new messages** button takes you down instead. **Messages** and **Scope & delivery** switch in the same space.
- A calmer thread: approvals, GitHub issues, previews and check results show as short activity lines under day markers. The header fits on two lines, the message type is a small menu, and on phones the composer tools are icons and Help moves into the topic header so the floating button never covers Send.
- The decision page is built for phones, and the help button no longer covers its buttons.
- The latest check result is always visible. The decision page shows **Compare** only when there is an earlier agreement.

### Testing and documentation

- 11 new database tests on real Postgres, 7 GitHub tests, a Hindi drafting test and 2 tests for the conversation's activity lines. With the existing tests, that makes 31 passing.
- 16 end-to-end journeys in Chrome against a local Supabase stack with a mock GitHub, runnable with `npm run test:e2e`. [TESTING.md](TESTING.md) lists the problems they found and how each was fixed.
- The README gives step-by-step setup (local and production), GitHub OAuth setup, and test commands. New documents: [FEATURES.md](FEATURES.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md).
