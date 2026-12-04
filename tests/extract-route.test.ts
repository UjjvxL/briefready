import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../app/api/extract/route.ts";

function request(source: string) {
  return new Request("http://localhost/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source }),
  });
}

test("the extraction route sends the strict schema and keeps every model claim in review", async (context) => {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "mock-key";
  const source = " Booking must be live on Friday.\nMaybe add deposits later. ";
  const result = { items: [
    { text: "Booking must be live on Friday.", quote: "Booking must be live on Friday.", status: "confirmed", kind: "constraint", question: null, priority: "launch" },
    { text: "Deposits are tentatively mentioned.", quote: "Maybe add deposits later.", status: "unclear", kind: "decision", question: "Are deposits in scope for launch?", priority: "scope" },
  ] };
  const fetchMock = context.mock.method(globalThis, "fetch", async () => Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(result) }] }],
  }));
  try {
    const response = await POST(request(source));
    assert.equal(response.status, 200);
    const [, init] = fetchMock.mock.calls[0].arguments as unknown as [string, RequestInit];
    const providerRequest = JSON.parse(String(init.body));
    assert.equal(providerRequest.input, source);
    assert.equal(providerRequest.store, false);
    assert.equal(providerRequest.text.format.strict, true);
    const { items } = await response.json();
    assert.equal(items[0].reviewed, false);
    assert.equal(items[1].status, "unclear");
    assert.equal(items[1].quote, "Maybe add deposits later.");

    fetchMock.mock.mockImplementationOnce(async () => Response.json({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: '{"items":[{"priority":"invalid"}]}' }] }],
    }));
    const failure = await POST(request(source));
    assert.equal(failure.status, 502);
    assert.match((await failure.json()).error, /manual draft/);
  } finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  }
});
