create table if not exists classics (
  id text primary key,
  title text not null,
  author text not null,
  dynasty text not null,
  description text not null,
  cover_url text,
  total_chapters integer not null,
  reading_type text not null default 'CONTINUOUS' check (reading_type in ('SHORT_FULL', 'CONTINUOUS', 'CHAPTER_BASED')),
  status text not null check (status in ('active', 'coming_soon')),
  sort_order integer not null default 0
);

create table if not exists chapters (
  id text primary key,
  classic_id text not null references classics(id) on delete cascade,
  chapter_no integer not null,
  title text not null,
  subtitle text not null,
  description text not null
);

create table if not exists sections (
  id text primary key,
  chapter_id text not null references chapters(id) on delete cascade,
  section_no integer not null,
  original_text text not null,
  word_count integer not null,
  estimated_seconds integer not null,
  difficulty text not null,
  unlock_order integer not null
);

create table if not exists sentences (
  id text primary key,
  section_id text not null references sections(id) on delete cascade,
  sentence_no integer not null,
  text text not null,
  pinyin text not null,
  tokens jsonb not null default '[]'::jsonb,
  pinyin_verified boolean not null default false,
  pronunciation_note text,
  pronunciation_notes jsonb not null default '[]'::jsonb,
  audio_url text,
  audio_slow_url text,
  duration_ms integer not null
);

create table if not exists insights (
  id text primary key,
  section_id text not null references sections(id) on delete cascade,
  unlock_repeat_count integer not null,
  type text not null,
  content text not null,
  question text not null,
  sort_order integer not null default 0
);

create table if not exists pronunciation_overrides (
  id text primary key,
  classic_id text not null references classics(id) on delete cascade,
  source_text text not null,
  context text not null,
  display_pinyin text not null,
  tts_text text not null,
  note text not null,
  verified boolean not null default false
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  nickname text,
  avatar text,
  created_at timestamptz not null default now()
);

create table if not exists user_classics (
  user_id uuid not null references users(id) on delete cascade,
  classic_id text not null references classics(id) on delete cascade,
  started_at timestamptz not null default now(),
  current_section_id text references sections(id),
  current_chapter_id text references chapters(id),
  current_sentence_id text references sentences(id),
  current_token_index integer not null default 0,
  full_read_count integer not null default 0,
  current_cycle_no integer not null default 1,
  total_read_count integer not null default 0,
  total_duration_seconds integer not null default 0,
  total_active_duration_seconds integer not null default 0,
  streak_days integer not null default 0,
  last_read_at timestamptz,
  primary key (user_id, classic_id)
);

create table if not exists user_section_progress (
  user_id uuid not null references users(id) on delete cascade,
  section_id text not null references sections(id) on delete cascade,
  listen_count integer not null default 0,
  follow_read_count integer not null default 0,
  visual_read_count integer not null default 0,
  independent_read_count integer not null default 0,
  total_repeat_count integer not null default 0,
  days_practiced integer not null default 0,
  mastery text not null default '初见',
  last_read_at timestamptz,
  next_review_at timestamptz,
  completed boolean not null default false,
  primary key (user_id, section_id)
);

create table if not exists reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  classic_id text references classics(id) on delete cascade,
  chapter_id text references chapters(id) on delete set null,
  section_id text not null references sections(id) on delete cascade,
  mode text not null check (mode in ('LISTEN', 'FOLLOW', 'VISUAL_READ', 'INDEPENDENT', 'REVIEW')),
  started_at timestamptz not null,
  finished_at timestamptz not null,
  duration_seconds integer not null,
  active_duration_seconds integer not null default 0,
  start_sentence_id text references sentences(id),
  start_token_index integer not null default 0,
  end_sentence_id text references sentences(id),
  end_token_index integer not null default 0,
  recognized_text text,
  completion_rate numeric,
  client_session_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_session_id)
);

create table if not exists user_preferences (
  user_id uuid primary key references users(id) on delete cascade,
  pinyin_mode text not null default 'pinyin',
  font_size text not null default 'comfortable',
  line_spacing text not null default 'comfortable',
  default_read_mode text not null default 'VISUAL_READ',
  daily_goal_minutes text not null default '10',
  playback_speed numeric not null default 1,
  theme text not null default 'light',
  reminder_enabled boolean not null default false
);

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

create index if not exists idx_sentences_section on sentences(section_id, sentence_no);
create index if not exists idx_sections_unlock on sections(unlock_order);
create index if not exists idx_reading_sessions_user_created on reading_sessions(user_id, created_at desc);
create index if not exists idx_reading_cycles_user_classic on reading_cycles(user_id, classic_id, cycle_no);
