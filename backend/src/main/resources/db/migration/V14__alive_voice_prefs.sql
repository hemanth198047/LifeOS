-- ALIVE A3: voice preferences for the companion (engine runs in the browser; nothing audio is stored or sent to LifeOS).
alter table companion_profiles
    add column tts_enabled boolean not null default false,        -- speak replies aloud
    add column tts_voice    text,                                  -- browser voice name, null = browser default
    add column tts_rate     real not null default 1.0 check (tts_rate between 0.5 and 2.0),
    add column tts_pitch    real not null default 1.0 check (tts_pitch between 0.0 and 2.0),
    add column stt_enabled  boolean not null default false;        -- show the push-to-talk microphone
