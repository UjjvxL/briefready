// One command for the end-to-end journeys: apply the schema to the local Supabase stack, build the app
// against it, start it with the mock GitHub settings, run tests/e2e/journeys.mjs and stop the server.
// Requires Docker, `npx supabase@3 start`, and Google Chrome. Usage: npm run test:e2e
import { spawn, spawnSync } from "node:child_process";
import { applyMigrations, localStatus } from "../../scripts/local-supabase.mjs";

const port = process.env.E2E_PORT ?? "3100";
const status = localStatus();
applyMigrations();

const appEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  GITHUB_CLIENT_ID: "e2e-client",
  GITHUB_CLIENT_SECRET: "e2e-secret",
  GITHUB_API_URL: "http://127.0.0.1:4010",
  GITHUB_WEB_URL: "http://127.0.0.1:4010",
};

if (process.env.E2E_SKIP_BUILD !== "1") {
  console.log("Building the app against the local stack…");
  const build = spawnSync("npx", ["next", "build"], { env: appEnv, stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const server = spawn("npx", ["next", "start", "-p", port, "-H", "127.0.0.1"], { env: appEnv, stdio: ["ignore", "ignore", "inherit"], detached: true });
const stop = () => { try { process.kill(-server.pid, "SIGTERM"); } catch {} };
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));

const origin = "http://127.0.0.1:" + port;
for (let attempt = 0; ; attempt += 1) {
  try { if ((await fetch(origin)).ok) break; } catch {}
  if (attempt > 120) { console.error("The app didn't start on " + origin); process.exit(1); }
  await new Promise((resolve) => setTimeout(resolve, 500));
}

const journeys = spawnSync("node", ["tests/e2e/journeys.mjs"], {
  stdio: "inherit",
  env: { ...process.env, E2E_APP_URL: origin, E2E_SUPABASE_URL: status.API_URL, E2E_SUPABASE_KEY: status.PUBLISHABLE_KEY, E2E_SUPABASE_SERVICE_KEY: status.SECRET_KEY },
});
process.exit(journeys.status ?? 1);
