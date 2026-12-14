import { readFile, writeFile } from 'node:fs/promises';

const content = JSON.parse(await readFile(new URL('../src/content.json', import.meta.url)));
const literal = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const json = (value) => literal(JSON.stringify(value)) + '::jsonb';
const section = (items, table) => `insert into ${table}(id,position,data) values\n` +
  items.map((item, index) => `(${literal(item.id)},${index},${json(item)})`).join(',\n') +
  '\non conflict (id) do update set position = excluded.position, data = excluded.data;\n';

const seed = [
  '-- Generated from src/content.json with npm run seed:sql.',
  'begin;',
  section(content.articles, 'public.articles'),
  'insert into learning_private.questions(id,kind,data) values\n' +
    content.questions.map((item) => `(${literal(item.id)},${literal(item.kind)},${json(item)})`).join(',\n') +
    '\non conflict (id) do update set kind = excluded.kind, data = excluded.data;',
  'commit;',
].join('\n\n') + '\n';
await writeFile(new URL('../supabase/seed.sql', import.meta.url), seed);
