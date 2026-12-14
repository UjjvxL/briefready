// Each chapter of the story as plain, readable frames. They are the story itself without WebGL or with
// reduced motion, and the screen reader's version of it while the 3D scene plays.
import CaseSketch from "./case-sketch";
import { launchOptions, sorted, threadStory } from "./landing-copy";

function Status({ tone, children }: { tone: "ok" | "warn" | "copper" | "risk" | "neutral"; children: string }) {
  return <span className="st" data-tone={tone}>{children}</span>;
}

export function Still({ id }: { id: string }) {
  switch (id) {
    case "collect":
      return (
        <div className="still still-collect">
          <div className="sp sp-chat">
            <span className="sp-who">Meera, on WhatsApp</span>
            <p>Need a website like Airbnb, something simple, preferably by next Friday.</p>
          </div>
          <div className="sp sp-voice">
            <span className="sp-who">Voice note, 0:42, as dictated</span>
            <p>“Guests must see photos and the price of each stay. Maybe online payments too?”</p>
          </div>
          <div className="sp sp-file"><span className="sp-kind">Photo</span><p>Sketch of the listing page</p></div>
          <div className="sp sp-file"><span className="sp-kind">PDF</span><p>Brand guide: “Use our logo and colours.”</p></div>
        </div>
      );
    case "open":
      return (
        <div className="still still-open">
          <CaseSketch open papers={4} className="still-case" />
          <ul className="sp-quotes">
            <li><span>Guests must see photos and the price of each stay.</span><small>Quote kept from the voice note</small></li>
            <li><span>Use our logo and colours.</span><small>Quote kept from the brand guide</small></li>
          </ul>
        </div>
      );
    case "sort":
      return (
        <div className="still still-sort">
          <section className="sp">
            <Status tone="ok">Confirmed</Status>
            <h3>Evidence</h3>
            <ul>{sorted.evidence.map((item) => <li key={item.text}>{item.text}<small>From the {item.from.replace(".pdf", " PDF").toLowerCase()}</small></li>)}</ul>
          </section>
          <section className="sp">
            <Status tone="warn">Unclear</Status>
            <h3>Uncertainties</h3>
            <ul>{sorted.unclear.map((item) => <li key={item.text}><q>{item.text}</q><small>From the {item.from.toLowerCase()}</small></li>)}</ul>
          </section>
          <section className="sp">
            <Status tone="copper">Ask the client</Status>
            <h3>Questions</h3>
            <ol>{sorted.questions.map((question) => <li key={question}>{question}</li>)}</ol>
          </section>
        </div>
      );
    case "rehearse":
      return (
        <div className="still still-rehearse">
          <div className="sp-options">
            {launchOptions.map((option) => (
              <section className="sp" key={option.name}>
                <Status tone="neutral">{option.name}</Status>
                <h3>{option.title}</h3>
                <p>{option.work}</p>
                <dl><dt>Depends on</dt><dd>{option.needs}</dd></dl>
                <Status tone={option.fits ? "ok" : "risk"}>{option.result}</Status>
              </section>
            ))}
          </div>
          <p className="sp-line"><span>Launch: next Friday</span><span>A is ready Thursday</span><span>B is 12 days late</span></p>
        </div>
      );
    case "agree":
      return (
        <div className="still still-agree">
          <div className="sp sp-chat"><span className="sp-who">Meera, client</span><p>{threadStory.client}</p></div>
          <div className="sp sp-chat sp-mine"><span className="sp-who">You, builder</span><p>{threadStory.builder}</p></div>
          <section className="sp sp-revision">
            <div className="sp-head"><h3>Revision 2</h3><Status tone="ok">Approved</Status></div>
            <dl>
              <dt>Scope</dt><dd>{threadStory.scope}</dd>
              <dt>Launch</dt><dd>Next Friday, fits</dd>
              <dt>Acceptance check</dt><dd>{threadStory.check}</dd>
            </dl>
          </section>
          <div className="sp sp-issue"><Status tone="ok">Open</Status><p><b>Issue #24</b> {threadStory.issue}</p></div>
          <div className="sp sp-check"><Status tone="ok">Passed</Status><p>Verified by Meera on the preview.</p></div>
        </div>
      );
    case "signoff":
      return (
        <div className="still still-signoff">
          <CaseSketch glow className="still-case" />
          <section className="sp">
            <span className="sp-who">Project brief, approved by the client</span>
            <h3>Meera Stays website</h3>
            <ul>
              <li>Listings with photos and prices</li>
              <li>Enquiry form</li>
              <li>Logo and brand colours</li>
            </ul>
            <p>Launch next Friday. Online payments come after.</p>
          </section>
        </div>
      );
    default:
      return null;
  }
}
