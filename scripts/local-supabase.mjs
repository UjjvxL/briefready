// Apply BriefReady's schema to the local Supabase stack and print the env values the app needs.
// Start the stack first with `npx supabase@3 start` (Docker required). Usage: npm run db:local
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const migrations = ["threads", "thread-attachments", "topic-coordination", "delivery"].map((name) => "supabase/" + name + ".sql");

export function localStatus() {
  let output;
  try {
    output = execFileSync("npx", ["--yes", "supabase@3", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    throw new Error("The local Supabase stack isn't running. Start it with `npx supabase@3 start` (Docker must be running).\n" + (error.stderr ?? ""));
  }
  const status = JSON.parse(output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1));
  if (!status.API_URL || !status.PUBLISHABLE_KEY || !status.SECRET_KEY) throw new Error("Unexpected `supabase status` output:\n" + output);
  return status;
}

export function applyMigrations() {
  const project = readFileSync("supabase/config.jsonc", "utf8").match(/"project_id":\s*"([^"]+)"/)?.[1] ?? "briefready";
  const psql = (args, input) => {
    try {
      return execFileSync("docker", ["exec", "-i", "supabase_db_" + project, "psql", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", ...args],
        { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    } catch (error) {
      throw new Error("psql failed in supabase_db_" + project + ":\n" + (error.stderr || error.message));
    }
  };
  // threads.sql creates the base tables and runs once; the later files are safe to re-run.
  const installed = psql(["-tA", "-c", "select to_regclass('public.topics') is not null"]).trim() === "t";
  for (const file of migrations) {
    if (installed && file.endsWith("/threads.sql")) { console.log("Skipped " + file + " (already installed)"); continue; }
    psql([], readFileSync(file, "utf8"));
    console.log("Applied " + file);
  }
}

if (import.meta.url === "file://" + process.argv[1]) {
  try {
    const status = localStatus();
    applyMigrations();
    console.log("\nAdd these to .env.local, then run npm run dev:\n");
    console.log("NEXT_PUBLIC_SUPABASE_URL=" + status.API_URL);
    console.log("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + status.PUBLISHABLE_KEY);
    console.log("\nLocal sign-in uses Google only if you configure it in supabase/config.jsonc; the e2e journeys sign in with test users instead.");
  } catch (error) {
    console.error(String(error.message ?? error));
    process.exitCode = 1;
  }
}
