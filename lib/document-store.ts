import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from './supabase';

type Data = Record<string, any>;
type Filter = Record<string, any>;
type Projection = Record<string, 0 | 1 | boolean>;
type Sort = Record<string, 1 | -1>;

function pathValue(value: Data, path: string): any {
  return path.split('.').reduce((current, key) => current == null ? undefined : current[key], value);
}

function setPath(value: Data, path: string, next: unknown) {
  const keys = path.split('.');
  let current = value;
  for (const key of keys.slice(0, -1)) {
    if (!current[key] || typeof current[key] !== 'object' || Array.isArray(current[key])) current[key] = {};
    current = current[key];
  }
  current[keys[keys.length - 1]] = next;
}

function deletePath(value: Data, path: string) {
  const keys = path.split('.');
  let current = value;
  for (const key of keys.slice(0, -1)) {
    current = current?.[key];
    if (!current || typeof current !== 'object') return;
  }
  delete current[keys[keys.length - 1]];
}

function matchesValue(actual: any, expected: any): boolean {
  if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
    return Object.entries(expected).every(([operator, value]) => {
      switch (operator) {
        case '$ne': return !matchesValue(actual, value);
        case '$nin': return Array.isArray(value) && !value.some((item) => matchesValue(actual, item));
        case '$in': return Array.isArray(value) && value.some((item) => matchesValue(actual, item));
        case '$exists': return Boolean(value) === (actual !== undefined);
        case '$regex': {
          if (typeof actual !== 'string') return false;
          const options = typeof expected.$options === 'string' ? expected.$options : '';
          try { return new RegExp(String(value), options).test(actual); } catch { return false; }
        }
        case '$options': return true;
        case '$eq': return matchesValue(actual, value);
        default: return false;
      }
    });
  }
  if (Array.isArray(actual)) return actual.some((item) => matchesValue(item, expected));
  if (actual instanceof Date) return actual.toISOString() === new Date(expected).toISOString();
  return actual === expected;
}

function matches(document: Data, filter: Filter): boolean {
  return Object.entries(filter ?? {}).every(([key, expected]) => {
    if (key === '$or') return Array.isArray(expected) && expected.some((part) => matches(document, part));
    if (key === '$and') return Array.isArray(expected) && expected.every((part) => matches(document, part));
    const actual = key === '_id' ? document._id : pathValue(document, key);
    return matchesValue(actual, expected);
  });
}

function project(document: Data, projection?: Projection): Data {
  if (!projection || Object.keys(projection).length === 0) return document;
  const included = Object.entries(projection).filter(([key, enabled]) => key !== '_id' && Boolean(enabled));
  if (included.length) {
    const output: Data = {};
    if (projection._id !== 0) output._id = document._id;
    for (const [path] of included) {
      const value = pathValue(document, path);
      if (value !== undefined) setPath(output, path, value);
    }
    return output;
  }
  const output = { ...document };
  for (const [path, enabled] of Object.entries(projection)) if (!enabled) deletePath(output, path);
  return output;
}

class DocumentCursor {
  private sortFields: Sort = {};
  private maxRows = Infinity;

  constructor(private readonly loadRows: () => Promise<Data[]>, private projection?: Projection) {}

  sort(fields: Sort) {
    this.sortFields = fields;
    return this;
  }

  limit(count: number) {
    this.maxRows = Math.max(0, count);
    return this;
  }

  async toArray() {
    const rows = [...await this.loadRows()];
    rows.sort((left, right) => {
      for (const [key, direction] of Object.entries(this.sortFields)) {
        const a = pathValue(left, key);
        const b = pathValue(right, key);
        if (a === b) continue;
        if (a === undefined || a === null) return -1 * direction;
        if (b === undefined || b === null) return 1 * direction;
        if (a < b) return -1 * direction;
        if (a > b) return 1 * direction;
      }
      return 0;
    });
    return rows.slice(0, this.maxRows).map((row) => project(row, this.projection));
  }

  async next() {
    return (await this.toArray())[0] ?? null;
  }
}

export class SupabaseDocumentCollection {
  constructor(private readonly collectionName: string) {}

  private async all(filter: Filter = {}): Promise<Data[]> {
    const client = getSupabaseAdmin();
    let query = client
      .from('app_documents')
      .select('doc_id, body')
      .eq('collection_name', this.collectionName);
    for (const [path, expected] of Object.entries(filter)) {
      if (path.startsWith('$') || (expected && typeof expected === 'object')) continue;
      if (path === '_id') query = query.eq('doc_id', String(expected));
      else {
        const parts = path.split('.');
        const jsonPath = parts.length === 1
          ? `body->>${parts[0]}`
          : `body->${parts.slice(0, -1).join('->')}->>${parts[parts.length - 1]}`;
        query = query.filter(jsonPath, 'eq', String(expected));
      }
    }

    const rows: Data[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Supabase read failed for ${this.collectionName}: ${error.message}`);
      const batch = data ?? [];
      rows.push(...batch.map((row) => ({ _id: row.doc_id, ...(row.body as Data) })));
      if (batch.length < pageSize) break;
    }
    return rows;
  }

  find(filter: Filter = {}, options?: { projection?: Projection }) {
    return new DocumentCursor(async () =>
      (await this.all(filter)).filter((document) => matches(document, filter))
    , options?.projection);
  }

  async findOne(filter: Filter = {}, options?: { projection?: Projection; sort?: Sort }) {
    const cursor = this.find(filter, options);
    if (options?.sort) cursor.sort(options.sort);
    return await cursor.limit(1).next();
  }

  async countDocuments(filter: Filter = {}) {
    return (await this.all(filter)).filter((document) => matches(document, filter)).length;
  }

  async insertOne(document: Data) {
    const id = String(document._id ?? document.userId ?? randomUUID());
    const body = { ...document };
    delete body._id;
    const { error } = await getSupabaseAdmin().from('app_documents').insert({
      collection_name: this.collectionName,
      doc_id: id,
      body,
    });
    if (error) throw new Error(`Supabase insert failed for ${this.collectionName}: ${error.message}`);
    return { insertedId: id };
  }

  async insertMany(documents: Data[]) {
    const rows = documents.map((document) => {
      const id = String(document._id ?? document.userId ?? randomUUID());
      const body = { ...document };
      delete body._id;
      return { collection_name: this.collectionName, doc_id: id, body };
    });
    const { error } = await getSupabaseAdmin().from('app_documents').insert(rows);
    if (error) throw new Error(`Supabase insert failed for ${this.collectionName}: ${error.message}`);
    return { insertedCount: rows.length };
  }

  async updateOne(filter: Filter, update: Data, options?: { upsert?: boolean }) {
    const document = await this.findOne(filter);
    const isInsert = !document;
    if (isInsert && !options?.upsert) return { matchedCount: 0, modifiedCount: 0, upsertedId: null };

    const id = String(document?._id ?? filter._id ?? filter.userId ?? randomUUID());
    const next = document ? { ...document } : { _id: id };
    if (isInsert && update.$setOnInsert) {
      for (const [path, value] of Object.entries(update.$setOnInsert)) setPath(next, path, value);
    }
    if (update.$set) for (const [path, value] of Object.entries(update.$set)) setPath(next, path, value);
    if (update.$unset) for (const path of Object.keys(update.$unset)) deletePath(next, path);
    if (update.$push) {
      for (const [path, value] of Object.entries(update.$push)) {
        const current = pathValue(next, path);
        const additions = value && typeof value === 'object' && '$each' in value ? (value as Data).$each : [value];
        setPath(next, path, [...(Array.isArray(current) ? current : []), ...additions]);
      }
    }
    const body = { ...next };
    delete body._id;
    const { error } = await getSupabaseAdmin().from('app_documents').upsert({
      collection_name: this.collectionName,
      doc_id: id,
      body,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'collection_name,doc_id' });
    if (error) throw new Error(`Supabase update failed for ${this.collectionName}: ${error.message}`);
    return { matchedCount: isInsert ? 0 : 1, modifiedCount: 1, upsertedId: isInsert ? id : null };
  }

  async deleteOne(filter: Filter) {
    const document = await this.findOne(filter);
    if (!document) return { deletedCount: 0 };
    const { error } = await getSupabaseAdmin().from('app_documents')
      .delete()
      .eq('collection_name', this.collectionName)
      .eq('doc_id', String(document._id));
    if (error) throw new Error(`Supabase delete failed for ${this.collectionName}: ${error.message}`);
    return { deletedCount: 1 };
  }
}

export function getDocumentCollection(name: string) {
  return new SupabaseDocumentCollection(name);
}
