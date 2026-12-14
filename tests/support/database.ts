import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// The SQL files in the order the README asks people to apply them.
export const migrations = ["threads.sql", "thread-attachments.sql", "topic-coordination.sql", "delivery.sql"];

// Just enough of Supabase for the migrations: API roles, auth helpers that read the request JWT,
// storage tables, and Supabase's default grants on new objects in the public schema.
const supabaseStubs = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema storage;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;
grant usage on schema auth, storage, public to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets,
  name text not null, owner_id text, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant select, insert, delete on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
`;

export type Person = { id: string; email: string };

export function person(n: number, email: string): Person {
  return { id: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"), email };
}

export async function createDatabase(people: Person[] = []) {
  const db = new PGlite();
  await db.exec(supabaseStubs);
  for (const file of migrations) await db.exec(readFileSync(new URL("../../supabase/" + file, import.meta.url), "utf8"));
  for (const { id, email } of people) await db.query("insert into auth.users(id, email) values ($1, $2)", [id, email]);
  return db;
}

/** Run a statement as a signed-in user, with row-level security enforced. */
export async function as<T = Record<string, unknown>>(db: PGlite, who: Person, sql: string, params: unknown[] = []) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: who.id, email: who.email, role: "authenticated" })]);
  await db.exec("set role authenticated");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}

/** Call an RPC the way PostgREST does: by named arguments, as the signed-in user. */
export function rpc(db: PGlite, who: Person, name: string, args: Record<string, unknown>) {
  const names = Object.keys(args);
  const casts: Record<string, string> = { payload: "::jsonb", materials: "::jsonb" };
  const list = names.map((key, index) => key + " => $" + (index + 1) + (casts[key] ?? "")).join(", ");
  const values = names.map((key) => typeof args[key] === "object" && args[key] !== null ? JSON.stringify(args[key]) : args[key]);
  return as(db, who, "select public." + name + "(" + list + ") as result", values);
}
