-- ALIVE: the companion is present on every screen and can talk with the user about what they are doing.
-- sees_context: the companion may be told which screen/topic/game the user is on (server looks the details up itself). On by default, disclosed, user can switch off.
-- conversation_mode: hands-free listen-and-reply loop (microphone only ever starts when the user turns it on on the device).
alter table companion_profiles
    add column sees_context boolean not null default true,
    add column conversation_mode boolean not null default false;
-- Only kind and time are stored (for cool-downs and hourly caps). No text, no content.
create table companion_events (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    kind text not null, spoke boolean not null default false, ai boolean not null default false,
    at timestamptz not null default now()
);
create index companion_events_user_at on companion_events(user_id, at desc);
