-- ALIVE: people-style companion avatars. The user builds how the companion is pictured (skin tone, hair, head covering, glasses, a label and pronouns).
-- Appearance is decoration only: the companion is an AI and says so; the label and pronouns never change what it can or cannot do.
alter table companion_profiles drop constraint if exists companion_profiles_avatar_check;
alter table companion_profiles add constraint companion_profiles_avatar_check check (avatar in ('orb','star','leaf','cloud','person'));
alter table companion_profiles add column look jsonb not null default '{}';
