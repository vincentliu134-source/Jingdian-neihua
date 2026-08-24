alter table user_preferences
  add column if not exists line_spacing text not null default 'comfortable';
