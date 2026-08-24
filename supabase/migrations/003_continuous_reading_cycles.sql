alter table classics
  add column if not exists reading_type text not null default 'CONTINUOUS'
  check (reading_type in ('SHORT_FULL', 'CONTINUOUS', 'CHAPTER_BASED'));

alter table user_classics
  add column if not exists current_chapter_id text references chapters(id),
  add column if not exists current_sentence_id text references sentences(id),
  add column if not exists current_token_index integer not null default 0,
  add column if not exists full_read_count integer not null default 0,
  add column if not exists current_cycle_no integer not null default 1,
  add column if not exists total_active_duration_seconds integer not null default 0,
  add column if not exists last_read_at timestamptz;

create table if not exists reading_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  classic_id text not null references classics(id) on delete cascade,
  cycle_no integer not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  progress_percent numeric not null default 0,
  active_duration_seconds integer not null default 0,
  completed boolean not null default false,
  unique (user_id, classic_id, cycle_no)
);

alter table reading_sessions
  add column if not exists classic_id text references classics(id) on delete cascade,
  add column if not exists chapter_id text references chapters(id) on delete set null,
  add column if not exists active_duration_seconds integer not null default 0,
  add column if not exists start_sentence_id text references sentences(id),
  add column if not exists start_token_index integer not null default 0,
  add column if not exists end_sentence_id text references sentences(id),
  add column if not exists end_token_index integer not null default 0;

create table if not exists focus_passages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  classic_id text not null references classics(id) on delete cascade,
  start_sentence_id text not null references sentences(id),
  end_sentence_id text not null references sentences(id),
  created_at timestamptz not null default now()
);

create table if not exists focus_passage_progress (
  focus_passage_id uuid primary key references focus_passages(id) on delete cascade,
  repeat_count integer not null default 0,
  listen_count integer not null default 0,
  follow_count integer not null default 0,
  independent_count integer not null default 0,
  mastery text not null default '初见',
  last_read_at timestamptz
);

create index if not exists idx_reading_cycles_user_classic
  on reading_cycles(user_id, classic_id, cycle_no);
