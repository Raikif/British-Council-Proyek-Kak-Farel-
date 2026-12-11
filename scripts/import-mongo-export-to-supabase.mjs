import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const [, , collectionName, filePath] = process.argv;
const allowedCollections = new Set([
  'courses', 'users', 'audit_logs', 'system_config',
  'discussions', 'testimonials', 'broadcasts', 'notifications',
]);
if (!allowedCollections.has(collectionName) || !filePath) {
  console.error('Usage: npm run migrate:mongo-export -- <collection> <mongoexport-json-file>');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');

const text = await readFile(filePath, 'utf8');
let documents;
try {
  const parsed = JSON.parse(text);
  documents = Array.isArray(parsed) ? parsed : [parsed];
} catch {
  documents = text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

const client = createClient(url, serviceKey, { auth: { persistSession: false } });
const rows = documents.map((document) => {
  const sourceId = document._id?.$oid ?? document._id ?? document.userId;
  if (!sourceId) throw new Error(`A document in ${collectionName} has no _id or userId.`);
  const body = { ...document };
  delete body._id;
  return { collection_name: collectionName, doc_id: String(sourceId), body };
});

let imported = 0;
for (let offset = 0; offset < rows.length; offset += 500) {
  const batch = rows.slice(offset, offset + 500);
  const { error } = await client.from('app_documents').upsert(batch, { onConflict: 'collection_name,doc_id' });
  if (error) throw new Error(`Supabase import failed for ${collectionName}: ${error.message}`);
  imported += batch.length;
}
console.log(`Imported ${imported} documents into ${collectionName}.`);
