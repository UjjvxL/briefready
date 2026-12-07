export const helpLinks = {
  studio: { href: "/app", label: "Open Draft Studio" },
  brief: { href: "/app/brief", label: "Review your brief" },
  rehearsal: { href: "/app/rehearsal", label: "Open Launch Rehearsal" },
  example: { href: "/app?example=booking", label: "Try the booking example", newTab: true },
  handoff: { href: "/app/handoff", label: "Open Handoff" },
  threads: { href: "/threads", label: "Open Shared Threads" },
  capture: { href: "/capture", label: "Open Browser Capture" },
  extension: { href: "https://github.com/UjjvxL/briefready/tree/main/extension", label: "Chrome extension setup", newTab: true },
  privacy: { href: "/privacy", label: "Read the privacy page" },
} as const;

export type HelpLink = keyof typeof helpLinks;
type Article = { id: string; title: string; cues: string[]; answer: string; links: HelpLink[] };

export const helpArticles: Article[] = [
  { id: "definition", title: "What is a project brief?", cues: ["definition of brief", "definition of breif", "what is brief", "what is breif", "define brief", "brief meaning", "what is project brief", "define project brief"],
    answer: "A project brief is a short document that explains what a project should achieve, who it is for, what will be delivered, and any important dates or constraints. For example, a website brief might name the pages, the launch date, and who must supply the photos.", links: [] },
  { id: "benefit", title: "Why use BriefReady?", cues: ["why should i use this", "why use briefready", "why use this", "what's the point", "what does briefready do", "what makes briefready"],
    answer: "BriefReady helps a client and builder agree on what will be built before work starts. Paste the original request, see which points are clear or still open, and test a dependency against the launch date. If the client asks for something new later, Shared Threads records exactly what changed and who approved it.", links: ["studio", "threads"] },
  { id: "start", title: "How do I start a brief?", cues: ["start a brief", "new brief", "build draft", "paste request", "draft studio", "getting started", "what is briefready", "write a brief", "client request"],
    answer: "Open Draft Studio and paste the client’s original message into Client request. Choose Build draft, review the requirements and questions, and then use Handoff to copy or discuss the brief. You can try the booking example in a separate tab.", links: ["studio", "example"] },
  { id: "evidence", title: "How do I review a requirement?", cues: ["requirement", "confirmed", "unclear", "missing details", "source quote", "original message", "evidence", "edit brief", "review requirement", "questions to ask"],
    answer: "Open Brief and select Edit & review on an item. Compare it with the original message and add an exact quote before confirming it. Use Source to highlight a linked quote. Leave uncertain details open and add a question the client can answer.", links: ["brief"] },
  { id: "rehearsal", title: "What is Launch Rehearsal?", cues: ["launch rehearsal", "rehearse", "compare options", "booking example", "deadline", "book now", "launch risk", "what if"],
    answer: "Launch Rehearsal compares two ways to implement an open decision. Enter the launch deadline and the expected date for each option’s dependency. The booking example lets you try an external booking page and an on-site flow. It also shows when an approved link would arrive too late.", links: ["rehearsal", "example"] },
  { id: "handoff", title: "How do I share my brief?", cues: ["handoff", "copy brief", "export brief", "share my brief", "share a brief", "send brief", "plain text", "client reply", "deliverables checklist"],
    answer: "Open Handoff. Choose Copy brief to share it as text, or switch to Plain text to copy it manually. To discuss it in BriefReady, choose Discuss in a thread, pick a topic, and select Insert handoff for review. You decide when to send it.", links: ["handoff", "threads"] },
  { id: "start-thread", title: "How do I start or invite someone to a thread?", cues: ["start a thread", "create a thread", "new topic", "start a topic", "invite client", "invite someone", "invite builder", "invite", "add participant", "share topic", "copy topic link", "shared threads", "thread"],
    answer: "Open Shared Threads, sign in with Google, and choose New topic. Enter a title, the other participant’s Google email, and your role. Create the topic, select Copy topic link, and send that link to the other person. They’ll need to sign in with the invited address.", links: ["threads"] },
  { id: "signin", title: "Why can’t I open an invited topic?", cues: ["sign in", "signin", "login", "log in", "wrong account", "google account", "invited email", "access denied", "unavailable", "cannot open", "can't open", "cant open", "can't i open", "cant i open", "unable to open", "link doesn't work", "otp", "topic link"],
    answer: "Use Continue with Google and select the exact address on the invitation. If you’re already signed in with another account, sign out, reopen the topic link, and choose the invited account. BriefReady uses Google sign-in for threads.", links: ["threads"] },
  { id: "attachments", title: "How do I attach a file or link?", cues: ["attachment", "attach", "upload", "add files", "add link", "file", "files", "photo", "pdf", "ppt", "pptx", "powerpoint", "mp4", "video", "screenshot", "drag and drop", "drive", "loom", "figma", "mb", "limit", "size"],
    answer: "Open an active thread and choose Add files or Add link below the message box. You can also drop files onto the composer or paste a screenshot. A message can include up to five files and links total, with a 6 MB limit per file. For a larger asset, share a Drive, Figma, or Loom link and check its sharing permissions.", links: ["threads"] },
  { id: "scope", title: "How do scope approvals work?", cues: ["scope", "revision", "proposal", "approve", "approval", "change request", "propose", "change the brief", "request changes", "previously agreed"],
    answer: "Open Scope & next step in a thread. Start a proposal there or choose Use in scope review under the source message. Enter the affected deliverable and proposed brief, with dates when you have them. The other participant can approve the exact revision or request changes. Approved versions stay in Revision history.", links: ["threads"] },
  { id: "waiting", title: "How do I assign a next step?", cues: ["waiting on", "your turn", "next step", "action needed", "assign", "who needs", "blocker", "unread"],
    answer: "Open Scope & next step and choose Assign next step. Pick Client or Builder and say what they need to do. The inbox’s Your turn filter shows topics waiting on your role. A pending scope proposal automatically assigns the review to the other person, and ordinary replies leave the assignment in place.", links: ["threads"] },
  { id: "close", title: "What happens when I close a topic?", cues: ["close", "closed", "archive", "reopen", "delete thread", "delete topic"],
    answer: "Inside a topic, use Close topic to end it for both participants. The messages, files, and scope history remain available. A closed topic is read-only, and the current interface has no reopen control.", links: ["threads"] },
  { id: "voice", title: "How do I use dictation?", cues: ["voice", "dictate", "dictation", "speech to text", "speech", "microphone", "mic", "hindi", "english", "हिंदी", "हिन्दी"],
    answer: "Choose a dictation language and select Dictate in the Draft Studio or a thread. Allow microphone access when your browser asks, speak, and review the text before building or sending. English and Hindi are available. If your browser doesn’t support dictation, you can still type or paste.", links: ["studio", "threads"] },
  { id: "capture", title: "How do I import text from another app?", cues: ["capture", "chrome extension", "extension", "whatsapp", "gmail", "instagram", "outlook", "browser", "send to briefready", "import", "load unpacked", "developer mode", "right click"],
    answer: "With Send to BriefReady installed in desktop Chrome, select text on a webpage, right-click, and choose Send selection to BriefReady. Review the selection, then choose the studio or a shared thread. You can also paste the text directly into Browser Capture. Nothing is sent to a thread until you press Send message.", links: ["capture", "extension"] },
  { id: "privacy", title: "Who can see my drafts and messages?", cues: ["privacy", "private", "stored", "storage", "secure", "who can see", "who can access", "download", "permissions", "save", "saved", "lost draft", "personal", "data"],
    answer: "The draft studio saves your active draft in this browser tab. Shared Threads stores messages and attachments for the two participants. Closing a topic keeps its history. External links use the sharing settings on the site that hosts them. This help chat doesn’t read your drafts or threads, and its messages stay in memory while BriefReady is open.", links: ["privacy", "threads"] },
];

export const starters = ["start", "rehearsal", "attachments", "scope"].map(id => helpArticles.find(article => article.id === id)!);

function normalize(value: string) {
  return value.toLowerCase().normalize("NFKC").replace(/[’‘]/g, "'").replace(/[^\p{L}\p{M}\p{N}']+/gu, " ").trim();
}

export function matchHelp(question: string, previous?: string) {
  const query = normalize(question);
  const words = new Set(query.split(" "));
  const withoutArticles = (value: string) => value.replace(/\b(a|an|the|my|your)\b/g, "").replace(/\s+/g, " ").trim();
  const phrases = " " + withoutArticles(query) + " ";
  const ranked = helpArticles.map(article => ({
    article,
    score: article.cues.reduce((sum, cue) => {
      const key = normalize(cue);
      if (key.includes(" ")) return sum + (phrases.includes(" " + withoutArticles(key) + " ") ? 5 : 0);
      if (words.has(key) || words.has(key + "s") || words.has(key + "ing")) return sum + 2;
      return sum;
    }, 0),
  })).sort((a, b) => b.score - a.score);
  if (query === "how" || /^(where|what about|who|can i|can they) (is it|do that|see it|find it|it)$/.test(query)) {
    return helpArticles.find(article => article.id === previous);
  }
  if (/^(what (is|are|does)|define|definition of|who (is|was))\b/.test(query)
    && !words.has("briefready") && ranked[0].score < 5) return;
  return ranked[0].score > 0 ? ranked[0].article : undefined;
}
