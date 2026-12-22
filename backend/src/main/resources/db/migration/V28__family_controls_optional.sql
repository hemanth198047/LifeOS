-- Parent and child accounts are opt-in for adults; under-18 and already linked accounts always see them.
alter table experience_prefs add column family_controls boolean not null default false;
