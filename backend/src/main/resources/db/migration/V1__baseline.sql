-- V1: baseline. Domain tables arrive in later migrations (see docs/IMPLEMENTATION_TRACKER.md).
create extension if not exists vector;
create extension if not exists pgcrypto;

create table app_meta (
    key        text primary key,
    value      text not null,
    updated_at timestamptz not null default now()
);
insert into app_meta(key, value) values ('product', 'LifeOS');
