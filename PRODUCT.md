# BriefReady product direction

BriefReady is an independent project by Ujjval Dubey. Its entry point is a message a freelancer already has. Its signature workflow is **Launch Rehearsal**. A freelancer can turn one unresolved choice into two plausible builds, show what each needs, and copy the comparison back into the client conversation. The reviewed reply updates the handoff while the acceptance check remains pending.

## Competitor review

| Product | What the published workflow does well | BriefReady’s response |
| --- | --- | --- |
| [ReqBrief](https://reqbrief.com/how-it-works) | A no-account client interview asks one question at a time and turns answers into an editable brief and kickoff plan. | Start from the message the freelancer has. Ask one decision question alongside what each answer changes. |
| [Content Snare](https://contentsnare.com/) | Tracks missing inputs at item level and gives clients a simple place to complete them. | Show the missing input beside the option that depends on it. State whether its expected date fits the launch target. |
| [Relume Publish](https://www.relume.ai/resources/publish/doc/getting-started-with-relume-publish) | Connects a website brief to a sitemap, wireframe, and design, with visible choices the user can override. | Preview the visitor’s experience for the booking example. Give people building other things an editable comparison for work, dependencies, and a handoff check. |

This comparison uses the products’ published workflows. It identifies a product position to test with freelancers. It makes no claim that BriefReady is the first product to compare implementation choices.

## Core workflow

- A browser-local route from a pasted request to editable items, original quotes, prioritized questions, a deliverables checklist, and a copyable brief. Suggestions require explicit review before they count as confirmed deliverables.
- An optional server-side OpenAI draft using Structured Outputs with Zod validation and literal quote checks.
- Two booking simulations and an editable decision comparison for a different project. Both compare dependency dates against the launch target and produce a copyable decision card.
- A reply preview and approval step that records the choice and leaves the selected handoff check pending.
- A responsive Next.js and TypeScript app with tab-scoped session storage and a synthetic walkthrough.

Shared Threads carries that handoff into a private conversation with files, scope revisions, and next steps. The Chrome extension and floating assistant support capture and quick help within the workflow.

## Delivered after Round 2

The three roadmap items from Round 2 are now part of the product:

1. **Share scope decisions from the apps clients use.** Share a specific revision through WhatsApp or Instagram, link a GitHub issue or pull request as context, and decide on a mobile page.
2. **Turn approved scope into a GitHub issue.** The builder reviews an issue draft tied to the approved revision and its acceptance check. The link is saved and reused.
3. **Verify a working preview with the client.** The client records the result of an acceptance check, and the check is flagged for a retest when the agreed scope changes.

Practice topics let one person try the whole flow. [docs/ROUND3.md](docs/ROUND3.md) has the details, and [docs/ROADMAP.md](docs/ROADMAP.md) covers what comes next.
