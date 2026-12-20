-- ALIVE: the companion can speak in the user's OWN recorded voice (adults only). The sample is biometric data: stored encrypted, deletable, never shared except with a provider the user explicitly chose.
create table voice_samples (
    user_id          uuid primary key references users(id) on delete cascade,
    file_id          uuid not null,
    mime             text not null,
    bytes            int  not null,
    seconds          numeric(5,1),
    consent_phrase   text not null,
    consent_at       timestamptz not null default now(),
    voice_ids        jsonb not null default '{}',      -- provider -> voice id ('self', 'elevenlabs')
    paid_key_enc     text,                              -- the user's own key for the paid service (AES-GCM)
    paid_key_hint    text,
    paid_consent_at  timestamptz,                       -- the user agreed that the recording is sent to the paid service
    created_at       timestamptz not null default now()
);
create table voice_clips (
    user_id    uuid not null references users(id) on delete cascade,
    hash       text not null,
    file_id    uuid not null,
    mime       text not null,
    provider   text not null,
    created_at timestamptz not null default now(),
    primary key (user_id, hash)
);
alter table companion_profiles add column voice_source text not null default 'builtin' check (voice_source in ('builtin','cloned'));
