import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';

// Embedded PostgreSQL for business rules. Only Supabase-owned infrastructure
// (auth, storage and cron registration) is stubbed; migrations run unchanged.
const root = new URL('../', import.meta.url);
const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid,bucket_id text,name text);
    create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create schema vault;
    create table vault.decrypted_secrets(name text,decrypted_secret text);
  `);
  for (const name of (await readdir(new URL('supabase/migrations/', root))).sort()) {
    if (!name.endsWith('.sql')) continue;
    try { await db.exec(await readFile(new URL('supabase/migrations/' + name, root), 'utf8')); }
    catch (error) { throw new Error(`Migration ${name}: ${error.message}`, { cause: error }); }
  }
  await db.exec(await readFile(new URL('supabase/seed.sql', root), 'utf8'));
  const tests = process.argv.slice(2);
  for (const name of tests.length ? tests : ['proficiency_progression.sql','study_flow.sql','optional_activity_skips.sql','quiz_metadata.sql']) {
    try { await db.exec(await readFile(new URL('tests/' + name, root), 'utf8')); }
    catch (error) { throw new Error(`Regression ${name}: ${error.message}`, { cause: error }); }
    console.log('PASS', name);
  }
} finally {
  await db.close();
}
