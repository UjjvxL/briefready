import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy | BriefReady" };

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <Link href="/">← BriefReady</Link>
      <h1>Privacy</h1>
      <section aria-labelledby="account">
        <h2 id="account">Google sign-in</h2>
        <p>BriefReady uses Google and Supabase Auth to sign you in. Your account includes the email address and basic profile information Google shares with Supabase. BriefReady uses your account identity and email to match you to private thread invitations. Sign-in requests basic account information and has no access to your Gmail, Drive, or calendar.</p>
      </section>
      <section aria-labelledby="threads">
        <h2 id="threads">Shared threads and drafts</h2>
        <p>Supabase stores topic titles, invited email addresses, participant roles, messages, and any handoff text you choose to send. Thread access is restricted to the participants. Closing a topic stops new messages and preserves the conversation.</p>
        <p>Files shared in threads are stored in a private Supabase bucket. Thread participants can download them, including after a topic closes. Shared links open on the external site, which manages its own access.</p>
        <p>Scope reviews and next steps are stored with the thread, including the proposed and approved wording, review outcomes, and who took each action. Browser captures are held in the review tab until you use or discard them, with a 30-minute limit on loading an unused capture.</p>
        <p>The help chat uses a built-in product guide, calculator, and on-device AI when available. It does not read your drafts or shared threads. Help chats are held in browser memory. If you choose Look up on Wikipedia, your browser sends that question to Wikipedia.</p>
        <p>The draft workspace stores your current draft in browser session storage. If the optional AI drafting tool is available and you choose to use it, your request text is sent to OpenAI for drafting. Dictation uses your browser’s speech recognition, which may process audio through its speech service. BriefReady adds the resulting text to your composer.</p>
      </section>
      <section aria-labelledby="contact">
        <h2 id="contact">Questions and deletion requests</h2>
        <p>Contact <a href="mailto:ujjvalxix19@gmail.com">ujjvalxix19@gmail.com</a> about access to your data or to request account or data deletion.</p>
      </section>
    </main>
  );
}
