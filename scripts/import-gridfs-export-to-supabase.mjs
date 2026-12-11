import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const [, , filesPath, chunksPath] = process.argv;
if (!filesPath || !chunksPath) {
  console.error('Usage: node --env-file=.env.local scripts/import-gridfs-export-to-supabase.mjs <gridfs-files.json> <gridfs-chunks.json>');
  process.exit(1);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');

async function readExport(path) {
  const text = await readFile(path, 'utf8');
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  }
}

function idValue(value) {
  return String(value?.$oid ?? value ?? '');
}

function binaryValue(value) {
  const base64 = value?.$binary?.base64 ?? value?.base64;
  if (typeof base64 !== 'string') throw new Error('A GridFS chunk is missing its base64 data.');
  return Buffer.from(base64, 'base64');
}

const files = await readExport(filesPath);
const chunks = await readExport(chunksPath);
const chunkMap = new Map();
for (const chunk of chunks) {
  const fileId = idValue(chunk.files_id);
  const items = chunkMap.get(fileId) ?? [];
  items.push(chunk);
  chunkMap.set(fileId, items);
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
let migrated = 0;
for (const file of files) {
  const oldId = idValue(file._id);
  const fileChunks = (chunkMap.get(oldId) ?? []).sort((left, right) => left.n - right.n);
  if (!oldId || !fileChunks.length) throw new Error(`GridFS file ${oldId || '(unknown)'} has no exported chunks.`);
  const bytes = Buffer.concat(fileChunks.map((chunk) => binaryValue(chunk.data)));
  const path = `${oldId}.webp`;
  const { error } = await supabase.storage.from('vtm-assets').upload(path, bytes, {
    contentType: 'image/webp',
    upsert: true,
    cacheControl: '31536000',
  });
  if (error) throw new Error(`Supabase Storage import failed for ${path}: ${error.message}`);
  migrated++;
}

function replaceAssetUrls(value) {
  if (typeof value === 'string') return value.replace(/\/api\/assets\/([a-f0-9]{24})(?!\.webp)/gi, '/api/assets/$1.webp');
  if (Array.isArray(value)) return value.map(replaceAssetUrls);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceAssetUrls(item)]));
  return value;
}

const { data: courseRows, error: readError } = await supabase.from('app_documents')
  .select('collection_name, doc_id, body')
  .eq('collection_name', 'courses');
if (readError) throw new Error(`Unable to update course asset URLs: ${readError.message}`);
for (const row of courseRows ?? []) {
  const body = replaceAssetUrls(row.body);
  const { error } = await supabase.from('app_documents').upsert({
    collection_name: row.collection_name,
    doc_id: row.doc_id,
    body,
  }, { onConflict: 'collection_name,doc_id' });
  if (error) throw new Error(`Unable to update course ${row.doc_id}: ${error.message}`);
}

console.log(`Imported ${migrated} GridFS images and updated course asset URLs.`);
