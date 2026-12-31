alter table public.hq_access add column recovery_hash text, add column invalid_before bigint not null default 0;
