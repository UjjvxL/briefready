// A stand-in for github.com and api.github.com used by the end-to-end journeys.
// It implements just the OAuth and REST endpoints BriefReady calls, and records created issues.
import http from "node:http";

export function startMockGitHub(port = 4010) {
  const issues = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const body = raw ? JSON.parse(raw) : null;
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(data === undefined ? "" : JSON.stringify(data));
    };

    if (url.pathname === "/login/oauth/authorize") {
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("code", "mock-code");
      back.searchParams.set("state", url.searchParams.get("state"));
      res.writeHead(302, { Location: back.href });
      return res.end();
    }
    if (url.pathname === "/login/oauth/access_token" && req.method === "POST") {
      return send(200, body?.code === "mock-code" ? { access_token: "mock-token", scope: "public_repo", token_type: "bearer" } : { error: "bad_verification_code" });
    }
    if (url.pathname === "/__issues") return send(200, issues);
    if (url.pathname.startsWith("/applications/")) return send(204);
    if (req.headers.authorization !== "Bearer mock-token") return send(401, { message: "Bad credentials" });
    if (url.pathname === "/user") return send(200, { login: "demo-builder" });
    if (url.pathname === "/user/repos") {
      return send(200, [
        { full_name: "demo-builder/booking-site", private: false, has_issues: true, archived: false, permissions: { push: true } },
        { full_name: "demo-builder/old-site", private: false, has_issues: true, archived: true, permissions: { push: true } },
      ]);
    }
    const create = url.pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/issues$/);
    if (create && req.method === "POST") {
      if (create[2] === "no-access") return send(404, { message: "Not Found" });
      const number = issues.length + 1;
      const issue = { number, html_url: "https://github.com/" + create[1] + "/" + create[2] + "/issues/" + number, title: body.title, body: body.body };
      issues.push(issue);
      return send(201, issue);
    }
    send(404, { message: "Not Found" });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, issues, url: "http://127.0.0.1:" + port })));
}

if (import.meta.url === "file://" + process.argv[1]) {
  const { url } = await startMockGitHub(Number(process.env.PORT ?? 4010));
  console.log("Mock GitHub listening on " + url);
}
