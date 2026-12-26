-- RecipeVault's database. Paste all of this into Supabase's SQL Editor and tap Run.
-- It's safe to run again: it doesn't delete anything that's saved.

-- Recipes the AI has already written, shared by everyone, so each video is only paid for once.
create table if not exists recipe_cache (
  id bigint generated always as identity primary key,
  source text not null,          -- facebook, youtube...
  video_id text not null,
  title text not null,
  recipe jsonb not null,
  source_url text not null,      -- the original link, never the video file
  created_at timestamptz not null default now(),
  unique (source, video_id)
);

-- Facebook share links don't contain the video's ID. This remembers which video each one goes to.
create table if not exists video_links (
  link text primary key,         -- like facebook/share/r/abc123
  source text not null,
  video_id text not null,
  created_at timestamptz not null default now()
);

-- Recipes being written right now. The phone keeps asking about its job until it's done.
create table if not exists recipe_jobs (
  id uuid primary key default gen_random_uuid(),
  link text not null,
  status text not null default 'working' check (status in ('working', 'done', 'failed')),
  recipe jsonb,
  error jsonb,
  created_at timestamptz not null default now()
);
create index if not exists recipe_jobs_link on recipe_jobs (link);

-- How many AI recipes each person has used today. person is a scrambled IP address, or 'everyone' for the total.
create table if not exists ai_usage (
  day date not null,
  person text not null,
  used integer not null default 0,
  primary key (day, person)
);

-- Checks the daily limits and starts a job, all in one go. Doing it in one go matters:
-- otherwise 20 requests at the same moment could all see "9 used" and all get through.
create or replace function start_recipe_job(p_link text, p_person text, p_person_limit integer, p_total_limit integer)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
  job uuid;
begin
  perform pg_advisory_xact_lock(4711); -- one at a time, please

  delete from recipe_jobs where created_at < now() - interval '2 days';
  delete from ai_usage where day < today - 7;

  -- Someone is already getting this video, so wait for that one instead of paying twice.
  select id into job from recipe_jobs
    where link = p_link and status = 'working' and created_at > now() - interval '6 minutes'
    limit 1;
  if job is not null then
    return jsonb_build_object('outcome', 'joined', 'job', job);
  end if;

  if coalesce((select used from ai_usage where day = today and person = 'everyone'), 0) >= p_total_limit then
    return jsonb_build_object('outcome', 'total_limit');
  end if;
  if coalesce((select used from ai_usage where day = today and person = p_person), 0) >= p_person_limit then
    return jsonb_build_object('outcome', 'person_limit');
  end if;

  insert into ai_usage (day, person, used) values (today, 'everyone', 1), (today, p_person, 1)
    on conflict (day, person) do update set used = ai_usage.used + 1;
  insert into recipe_jobs (link) values (p_link) returning id into job;
  return jsonb_build_object('outcome', 'started', 'job', job);
end;
$$;

-- Lock everything, so only our server's secret key can read or change it.
alter table recipe_cache enable row level security;
alter table video_links enable row level security;
alter table recipe_jobs enable row level security;
alter table ai_usage enable row level security;
revoke all on recipe_cache, video_links, recipe_jobs, ai_usage from anon, authenticated;
revoke all on function start_recipe_job from public, anon, authenticated;
grant select, insert, update, delete on recipe_cache, video_links, recipe_jobs, ai_usage to service_role;
grant execute on function start_recipe_job to service_role;
