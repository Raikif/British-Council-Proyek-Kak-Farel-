# Voicing The Mute

Admin dashboard and free learning experience built with Next.js, Supabase, and Groq.

## Install Supabase

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/schema.sql`](supabase/schema.sql). It creates the JSONB document table, indexes, enables row-level security, and creates the private `vtm-assets` Storage bucket.
3. In Project Settings, copy the Project URL and the `service_role` key. The service-role key is server-only and must never use a `NEXT_PUBLIC_` prefix.
4. Copy `.env.example` to `.env.local` and set the variables below.

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
JWT_SECRET=<long-random-secret>
GROQ_ENCRYPTION_KEY=<different-long-random-secret>
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=<unique-password-at-least-12-characters>
GROQ_API=
```

`INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` bootstrap the first Super Admin on first login if no Super Admin exists. Remove both after creating the account. Keep `JWT_SECRET` and `GROQ_ENCRYPTION_KEY` stable across deploys. `GROQ_API` is optional if a key is configured from the Super Admin settings.

Then run:

```bash
npm install
npm run dev
```

Open http://localhost:3000. The fixed course document is initialized when an admin opens Metadata Kursus. All database access is server-side through `SUPABASE_SERVICE_ROLE_KEY`; the browser never receives that key.

## Data Layout

Application documents are stored as JSONB rows in `public.app_documents`, keyed by `collection_name` and `doc_id`. The logical collections are `courses`, `users`, `audit_logs`, `system_config`, `discussions`, `testimonials`, `broadcasts`, and `notifications`. Game images are stored in the private `vtm-assets` Storage bucket and served through `/api/assets/{filename}`.

## Import Existing Mongo Exports

If the old MongoDB is reachable from a machine with MongoDB Database Tools installed, export each collection as JSON and import it into Supabase. Example for the course document:

```powershell
mongoexport --uri "$env:MONGODB_URI" --db ruangkelas --collection courses --jsonArray --out .\courses.json
npm run migrate:mongo-export -- courses .\courses.json
```

Repeat for `users`, `audit_logs`, `system_config`, `discussions`, `testimonials`, `broadcasts`, and `notifications`. The importer upserts by the original document ID, so it can be rerun. Keep exports and connection strings out of source control.

GridFS images need two additional exports because they are stored as files and chunks:

```powershell
mongoexport --uri "$env:MONGODB_URI" --db ruangkelas --collection vtm_assets.files --jsonArray --out .\gridfs-files.json
mongoexport --uri "$env:MONGODB_URI" --db ruangkelas --collection vtm_assets.chunks --jsonArray --out .\gridfs-chunks.json
npm run migrate:gridfs-export -- .\gridfs-files.json .\gridfs-chunks.json
```

The importer copies WebP files to Supabase Storage and rewrites old `/api/assets/{ObjectId}` references in course documents.

## Deployment

Set the same Supabase and secret environment variables in the hosting provider. The service-role key needs database access to `app_documents` and Storage access to `vtm-assets`. Do not expose it to client code. Run `npm run build` before deployment.
