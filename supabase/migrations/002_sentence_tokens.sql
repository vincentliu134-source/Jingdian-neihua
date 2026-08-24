alter table sentences
  add column if not exists tokens jsonb not null default '[]'::jsonb;

alter table sentences
  add column if not exists pronunciation_notes jsonb not null default '[]'::jsonb;
