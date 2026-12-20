-- Providers pick the best model that is available right now (default on). A manual model choice turns this off for that provider.
alter table ai_providers add column auto_model boolean not null default true;
