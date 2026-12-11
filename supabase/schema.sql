create table if not exists public.app_documents (
  collection_name text not null,
  doc_id text not null,
  body jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection_name, doc_id)
);

create index if not exists app_documents_collection_idx
  on public.app_documents (collection_name);

create index if not exists app_documents_body_gin_idx
  on public.app_documents using gin (body jsonb_path_ops);

alter table public.app_documents enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vtm-assets', 'vtm-assets', false, 10485760, array['image/webp']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
