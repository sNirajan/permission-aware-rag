-- Who owns text, the documents, and the pieces that are searched.
create extension if not exists vector;

-- A tenant is one organization that shares the system with others.
create table tenants (
  id text primary key
);

-- 'public' is a real owner. An empty owner is an error, so forgetting it can
-- never make a document public.
insert into tenants (id) values ('northbank'), ('cedarline'), ('public');

create table documents (
  id              bigint generated always as identity primary key,
  tenant_id       text not null references tenants (id),
  file            text not null,
  title           text not null,
  status          text not null check (status in ('Current', 'Final', 'Draft', 'Superseded')),
  -- What the vectors were made from. Ingest skips a document when both are the same.
  content_hash    text not null,
  embedding_model text not null,
  -- Two organizations may use the same file name.
  unique (tenant_id, file),
  -- Needed by the foreign key in chunks.
  unique (id, tenant_id)
);

create table chunks (
  id          bigint generated always as identity primary key,
  document_id bigint not null,
  -- Stored here too, so row-level security can protect the text itself (step 6).
  tenant_id   text not null,
  position    integer not null check (position >= 0),
  section     text not null,
  content     text not null check (content <> ''),
  -- A vector of only zeros has no direction, so no search would ever find it.
  embedding   vector(1536) not null check (vector_norm(embedding) > 0),
  unique (document_id, position),
  -- Both columns together: a chunk cannot have another owner than its document.
  foreign key (document_id, tenant_id) references documents (id, tenant_id) on delete cascade
);

-- No vector index on purpose: search is exact until measurements ask for more.
