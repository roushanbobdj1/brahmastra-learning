import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
const root=new URL('../',import.meta.url).pathname;
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid,bucket_id text,name text); create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',created_at timestamptz default now(),last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'authenticated')$$;
create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text);`);
for(const n of (await readdir(root+'/supabase/migrations')).sort()){
 try {await db.exec(await readFile(root+'/supabase/migrations/'+n,'utf8'));}
 catch(e){console.error('MIGRATION FAIL',n,e.message,e.where);process.exit(1);}
}
console.log('All migrations applied');
await db.exec(await readFile(root+'/practice-seed.sql','utf8'));
console.log('Practice bank seeded');
for(const n of ['practice_flow.sql','smart_questions.sql','completion_days.sql']){
 try {await db.exec(await readFile(root+'/tests/'+n,'utf8'));console.log('PASS',n);}
 catch(e){console.error('FAIL',n,e.message,e.where);process.exitCode=1;break;}
}

await db.close();
